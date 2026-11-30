import * as path from "node:path";
import {
  CfnOutput,
  Duration,
  RemovalPolicy,
  Stack,
  type StackProps,
  aws_budgets as budgets,
  aws_cloudfront as cloudfront,
  aws_cloudfront_origins as origins,
  aws_dynamodb as dynamodb,
  aws_iam as iam,
  aws_lambda as lambda,
  aws_logs as logs,
  aws_s3 as s3,
  aws_s3_deployment as s3deploy,
} from "aws-cdk-lib";
import type { Construct } from "constructs";

const ROOT = path.join(__dirname, "..", "..", "..");

export interface DubashStackProps extends StackProps {
  livekit: { url: string; apiKey: string; apiSecret: string };
  /** SSM SecureString holding the Firebase service-account JSON (created by deploy.sh). */
  firebaseParam: string;
  /** Optional: email for a $1 monthly cost alert. */
  budgetEmail?: string;
}

/**
 * Everything on AWS's always-free tier (plus a few KB of S3 storage):
 *   web  -> S3 (private) + CloudFront; /api/* -> Lambda (same origin, no CORS)
 *   api  -> Lambda (Function URL, ARM, Node 22) + DynamoDB (provisioned 5/5)
 * The translator agent runs on LiveKit Cloud, not here.
 */
export class DubashStack extends Stack {
  constructor(scope: Construct, id: string, props: DubashStackProps) {
    super(scope, id, props);

    // --- data ---------------------------------------------------------------
    const table = new dynamodb.Table(this, "Table", {
      partitionKey: { name: "pk", type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PROVISIONED, // always-free: 25 RCU / 25 WCU
      readCapacity: 5,
      writeCapacity: 5,
      removalPolicy: RemovalPolicy.DESTROY, // hackathon project; flip to RETAIN for real users
    });

    // --- call API -----------------------------------------------------------
    const logGroup = new logs.LogGroup(this, "ApiLogs", {
      retention: logs.RetentionDays.ONE_WEEK,
      removalPolicy: RemovalPolicy.DESTROY,
    });

    const api = new lambda.Function(this, "Api", {
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      handler: "lambda.handler",
      code: lambda.Code.fromAsset(path.join(ROOT, "backend", "api", "dist")),
      memorySize: 512,
      timeout: Duration.seconds(20),
      logGroup,
      environment: {
        TABLE_NAME: table.tableName,
        FIREBASE_SA_PARAM: props.firebaseParam,
        LIVEKIT_URL: props.livekit.url,
        LIVEKIT_API_KEY: props.livekit.apiKey,
        LIVEKIT_API_SECRET: props.livekit.apiSecret,
        NODE_OPTIONS: "--enable-source-maps",
      },
    });
    table.grantReadWriteData(api);
    api.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["ssm:GetParameter"],
        resources: [this.formatArn({ service: "ssm", resource: "parameter", resourceName: props.firebaseParam.replace(/^\//, "") })],
      }),
    );
    const apiUrl = api.addFunctionUrl({ authType: lambda.FunctionUrlAuthType.NONE });

    // --- web ----------------------------------------------------------------
    const bucket = new s3.Bucket(this, "Web", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // /call/ and /call -> /call/index.html (static export with trailingSlash).
    const indexRewrite = new cloudfront.Function(this, "IndexRewrite", {
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(`
function handler(event) {
  var r = event.request;
  if (r.uri.endsWith("/")) { r.uri += "index.html"; }
  else if (r.uri.split("/").pop().indexOf(".") === -1) { r.uri += "/index.html"; }
  return r;
}`),
    });

    const cdn = new cloudfront.Distribution(this, "Cdn", {
      comment: "Dubash web + /api",
      defaultRootObject: "index.html",
      priceClass: cloudfront.PriceClass.PRICE_CLASS_200, // includes India edge locations
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(bucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        functionAssociations: [{ function: indexRewrite, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST }],
      },
      additionalBehaviors: {
        "/api/*": {
          origin: new origins.FunctionUrlOrigin(apiUrl),
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
          cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        },
      },
      errorResponses: [{ httpStatus: 404, responseHttpStatus: 404, responsePagePath: "/404/index.html" }],
    });

    new s3deploy.BucketDeployment(this, "WebFiles", {
      sources: [s3deploy.Source.asset(path.join(ROOT, "frontend", "web", "out"))],
      destinationBucket: bucket,
      distribution: cdn,
      distributionPaths: ["/*"],
      memoryLimit: 512,
    });

    // --- cost guard ----------------------------------------------------------
    if (props.budgetEmail) {
      new budgets.CfnBudget(this, "OneDollarBudget", {
        budget: {
          budgetName: "dubash-1usd",
          budgetType: "COST",
          timeUnit: "MONTHLY",
          budgetLimit: { amount: 1, unit: "USD" },
        },
        notificationsWithSubscribers: [
          {
            notification: { notificationType: "ACTUAL", comparisonOperator: "GREATER_THAN", threshold: 50, thresholdType: "PERCENTAGE" },
            subscribers: [{ subscriptionType: "EMAIL", address: props.budgetEmail }],
          },
        ],
      });
    }

    new CfnOutput(this, "WebUrl", { value: `https://${cdn.distributionDomainName}` });
    new CfnOutput(this, "ApiUrl", { value: apiUrl.url, description: "EXPO_PUBLIC_API_URL for the Android app" });
  }
}
