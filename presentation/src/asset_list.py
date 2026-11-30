"""Approved asset registry: output name -> generated source file + processing mode."""


def register_all(r):
    # Slide 04 feature objects
    r("feat1_voice", "feat1_voice.png")
    r("feat2_bidir", "feat2_bidir.png")
    r("feat3_polish", "feat3_polish.png")
    r("feat4_codemix", "feat4_codemix.png")
    r("feat5_critical", "feat5_critical.png")
    r("feat6_summary", "feat6_summary.png")
    # Slide 07 architecture objects
    r("arch_phoneA", "arch_phoneA.png")
    r("arch_phoneB", "arch_phoneB_v2.png")
    r("arch_sfu", "arch_sfu.png")
    r("arch_worker", "arch_worker.png")
    r("arch_gemini", "arch_gemini.png")
    r("arch_sarvam", "arch_sarvam.png")
    r("arch_intel", "arch_intel.png")
    r("arch_trust", "arch_trust.png")
    r("arch_monitor", "arch_monitor.png")
    # Scenes
    r("hero_phone", "hero_phone.png", pad=0.03)
    r("idea_diorama", "idea_diorama.png", mode="objectfull", fade_top=0.16)
    r("process_env", "process_env.png", mode="objectfull")
    r("stack", "stack.png", pad=0.03)
    r("waveform", "waveform.png", pad=0.0)
    r("cover_phones", "cover_phones.png", mode="photo", max_px=2400)
    r("problem_before", "problem_before.png", mode="photo")
    r("problem_after", "problem_after.png", mode="photo")
    r("closing", "closing.png", mode="photo", max_px=2400, fade_bottom=(0.56, 0.86))
    for n in ("ui_join", "ui_language", "ui_consent", "ui_call", "ui_confirm", "ui_summary"):
        r(n, (n + "_tamil.png") if n == "ui_call" else (n + ".png"), pad=0.03)
    for n in ("impact_students", "impact_traders", "impact_exporters", "impact_clinics", "impact_families"):
        r(n, (n + "_v2.png") if n == "impact_clinics" else (n + ".png"), mode="photo", max_px=1200)
