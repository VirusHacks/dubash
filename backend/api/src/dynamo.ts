/**
 * DynamoDB store (AWS Lambda). One table, partition key `pk`:
 *   U#<uid>   user profile
 *   H#<hash>  phone-hash -> uid (contact matching; one account per number)
 *   C#<id>    call
 * Uses only Get/Put/Update/Delete/BatchGet, which fit DynamoDB's always-free tier.
 */
import { randomUUID } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  BatchGetCommand,
  type BatchGetCommandOutput,
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { hashPhone } from "./phone.ts";
import type { Call, CallStatus, Store, User } from "./store.ts";

const BATCH = 100; // DynamoDB BatchGetItem limit

type Item = Record<string, unknown>;

function toUser(it: Item | undefined): User | null {
  if (!it) return null;
  return {
    uid: it.uid as string,
    phone: it.phone as string,
    phoneHash: it.phoneHash as string,
    name: it.name as string,
    lang: it.lang as string,
    pushToken: (it.pushToken as string | undefined) ?? null,
  };
}

function toCall(it: Item | undefined): Call | null {
  if (!it) return null;
  return {
    id: it.id as string,
    callerUid: it.callerUid as string,
    calleeUid: it.calleeUid as string,
    room: it.room as string,
    video: Boolean(it.video),
    status: it.status as CallStatus,
    createdMs: Number(it.createdMs),
  };
}

function isConditionFailure(e: unknown): boolean {
  return (e as { name?: string }).name === "ConditionalCheckFailedException";
}

export function dynamoStore(table: string, opts: { endpoint?: string; region?: string } = {}): Store {
  const doc = DynamoDBDocumentClient.from(new DynamoDBClient({ endpoint: opts.endpoint, region: opts.region }), {
    marshallOptions: { removeUndefinedValues: true },
  });

  async function batchGet(keys: string[]): Promise<Item[]> {
    const out: Item[] = [];
    for (let i = 0; i < keys.length; i += BATCH) {
      let request: Record<string, { Keys: Item[] }> | undefined = {
        [table]: { Keys: keys.slice(i, i + BATCH).map((pk) => ({ pk })) },
      };
      // Retry unprocessed keys (throttling on the small free-tier capacity).
      for (let attempt = 0; request && attempt < 5; attempt++) {
        const res: BatchGetCommandOutput = await doc.send(new BatchGetCommand({ RequestItems: request }));
        out.push(...(res.Responses?.[table] ?? []));
        const left: Item[] | undefined = res.UnprocessedKeys?.[table]?.Keys;
        request = left?.length ? { [table]: { Keys: left as Item[] } } : undefined;
        if (request) await new Promise((r) => setTimeout(r, 50 * 2 ** attempt));
      }
    }
    return out;
  }

  const store: Store = {
    async upsertUser(u) {
      const phoneHash = hashPhone(u.phone);
      const prev = await store.getUser(u.uid);
      // Claim the number (only if free or already ours) before writing the profile.
      await doc.send(
        new PutCommand({
          TableName: table,
          Item: { pk: `H#${phoneHash}`, uid: u.uid },
          ConditionExpression: "attribute_not_exists(pk) OR uid = :uid",
          ExpressionAttributeValues: { ":uid": u.uid },
        }),
      );
      await doc.send(
        new PutCommand({
          TableName: table,
          Item: { pk: `U#${u.uid}`, ...u, phoneHash, pushToken: prev?.pushToken ?? undefined },
        }),
      );
      if (prev && prev.phoneHash !== phoneHash) {
        await doc.send(new DeleteCommand({ TableName: table, Key: { pk: `H#${prev.phoneHash}` } }));
      }
      return (await store.getUser(u.uid))!;
    },

    async getUser(uid) {
      const res = await doc.send(new GetCommand({ TableName: table, Key: { pk: `U#${uid}` } }));
      return toUser(res.Item);
    },

    async getUserByPhone(phone) {
      const res = await doc.send(new GetCommand({ TableName: table, Key: { pk: `H#${hashPhone(phone)}` } }));
      return res.Item ? store.getUser(res.Item.uid as string) : null;
    },

    async setPushToken(uid, token) {
      try {
        await doc.send(
          new UpdateCommand({
            TableName: table,
            Key: { pk: `U#${uid}` },
            UpdateExpression: "SET pushToken = :t",
            ConditionExpression: "attribute_exists(pk)",
            ExpressionAttributeValues: { ":t": token },
          }),
        );
        return true;
      } catch (e) {
        if (isConditionFailure(e)) return false;
        throw e;
      }
    },

    async matchHashes(hashes, excludeUid) {
      const owners = await batchGet([...new Set(hashes)].map((h) => `H#${h}`));
      const uids = [...new Set(owners.map((o) => o.uid as string))].filter((uid) => uid !== excludeUid);
      const users = (await batchGet(uids.map((uid) => `U#${uid}`))).map((it) => toUser(it)!);
      return users.sort((a, b) => a.name.localeCompare(b.name));
    },

    async createCall(c) {
      const id = randomUUID();
      const call: Call = { id, ...c, room: `call-${id}`, status: "ringing", createdMs: Date.now() };
      await doc.send(new PutCommand({ TableName: table, Item: { pk: `C#${id}`, ...call } }));
      return call;
    },

    async getCall(id) {
      const res = await doc.send(new GetCommand({ TableName: table, Key: { pk: `C#${id}` } }));
      return toCall(res.Item);
    },

    async setCallStatus(id, status, from) {
      const names = from.map((_, i) => `:f${i}`);
      try {
        await doc.send(
          new UpdateCommand({
            TableName: table,
            Key: { pk: `C#${id}` },
            UpdateExpression: "SET #s = :s",
            ConditionExpression: `#s IN (${names.join(", ")})`,
            ExpressionAttributeNames: { "#s": "status" },
            ExpressionAttributeValues: { ":s": status, ...Object.fromEntries(from.map((f, i) => [names[i], f])) },
          }),
        );
        return true;
      } catch (e) {
        if (isConditionFailure(e)) return false;
        throw e;
      }
    },

    async deleteCall(id) {
      await doc.send(new DeleteCommand({ TableName: table, Key: { pk: `C#${id}` } }));
    },
  };
  return store;
}
