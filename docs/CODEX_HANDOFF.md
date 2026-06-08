# Codex Handoff: Agent Resume Optimization

This workspace is a migration copy for the Agent resume optimization thread.

## Source Context

- Original thread ID: `019ea245-5716-7272-8310-089385613ce9`
- Delegating thread ID: `019ea74e-73fa-72e1-a702-163a4f90d360`
- Original working directory: `C:\Users\思辰\Documents\Codex\2026-06-07\ai-agent-outputs-ai-pdf-jd`
- Current working directory: `C:\Users\思辰\Documents\agent简历优化`

Important note: the delegated context said `docs/CODEX_HANDOFF.md` was generated in the original thread, but this file was not present in either the current empty workspace or the original working directory when checked on 2026-06-08. This handoff was reconstructed from the delegation text and the original `outputs` / `work` files.

## Migrated Files

- `outputs/scoring_calibration_notes.txt`
- `outputs/final_resume_match_report.txt`
- `outputs/custom_resume_sample_b_ai.txt`
- `outputs/custom_resume_sample_ai_experience.txt`
- `outputs/custom_resume_module_notes.txt`
- `work/generate_final_reports.py`
- `work/custom_resume_generator.py`
- `work/prompts/custom_resume_generation_prompt.md`

## Verified Resume Facts

Only the following facts are considered verified unless the user provides additional source material:

- Education: Changchun Normal University, Computer Science and Technology undergraduate degree, `2023/09 - 2027/06`.
- Academic standing: top 10% major ranking, two consecutive third-class scholarships.
- Coursework: data structures, algorithm design, operating systems, computer networks, web development.
- Short-video matrix project: Douyin vertical short-video matrix, data operations lead / co-founder, `2025/11 - present`.
- Short-video results: 8,800 followers and two million-view videos.
- Short-video actions: account cold start, traffic-distribution logic analysis, core metric monitoring, daily data review SOP, topic and content strategy iteration.
- Local life service system: business management system MVP with a launched WeChat mini-program.
- Local life role: product / backend development / AI-assisted development.
- Local life actions: business flow design, backend APIs, database, management system, AI-assisted development and iteration.
- AI tools used: Codex, Claude Code, CCSwitch, Echobrid, Gemini, Reasonix.

Do not invent name, phone number, email, portfolio link, project dates, tools, business metrics, user numbers, revenue, conversion, or efficiency percentages.

## Core Calibration Rule

Ordinary B-side system experience can prove:

- Business system construction.
- Product delivery.
- Basic backend / database / management-system ability.
- AI-assisted development awareness.
- Requirement decomposition and process design.

It cannot directly prove:

- RAG project experience.
- Agent project experience.
- Knowledge graph experience.
- LLM application architecture ability.
- Model evaluation ability.
- AI workflow orchestration.
- AI technical selection.
- Model training or inference experience.

When a JD is centered on RAG, Agent, knowledge graph, LLM application architecture, model evaluation, vector database, Embedding, retrieval augmentation, AI workflow, or AI technical selection, and the resume has no explicit evidence, apply these caps:

- Keyword hit score: at most `12/20`.
- Evidence strength: at most `13/20`.
- Experience relevance: at most `12/20`.
- Total score: usually no more than `62/100`.

The final calibrated report used:

- Data operations / content growth / AI product operations: `78/100`.
- AI product manager / AI project manager: `63/100`.
- Agent / RAG / LLM application / AI solution: `55/100`.

The `63/100` score for AI product / project manager is slightly above 62 only because the abstracted role can include junior, business-side, or product-assistant work rather than a fully technical AI architecture JD.

## Expression Rules

Safe expressions:

- AI-assisted development experience.
- Used AI tools to support requirement decomposition, code generation, debugging, and iteration.
- Completed business system MVP launch.
- Product delivery experience from requirement flow, interfaces, database, management system, and launch.
- Currently supplementing RAG / Agent project practice.

Avoid or forbid unless the user provides explicit evidence:

- "Led LLM application architecture design."
- "Has RAG / Agent project experience."
- "Responsible for AI intelligent product solution delivery."
- "Strong Prompt engineering ability."
- "Model training."
- "Knowledge graph."
- "Model evaluation."
- "Vector database / Embedding / retrieval augmentation."
- "GPT API / AI interface."
- "SQL, Axure, XMind, PRD, prototypes, user interviews, A/B tests, Feishu multidimensional table."
- "Commercial revenue, conversion rate, efficiency improvement percentage."

Sensitive phrasing:

- Do not write "躲避审查" in a resume.
- Safer wording: "配置化上线与展示控制机制" or "灰度 / 配置化展示策略", with an interview explanation prepared.

## Workflow For Future Work

For any new JD or resume generation:

1. Parse the JD and identify whether it is a strong AI technical role.
2. Build or update the resume fact-check table first.
3. Separate strong, medium, weak, and missing evidence.
4. Apply the strong-AI scoring caps when needed.
5. Generate the report or tailored resume only from verified facts.
6. Put JD-required but unsupported abilities into "suggested supplement", "needs user confirmation", or "interview preparation", not into the resume body.
7. Clearly distinguish "can prove" from "cannot extrapolate".

## Existing Generator

Use `work/custom_resume_generator.py` for JD-targeted drafts:

```powershell
python work/custom_resume_generator.py --jd-file path\to\jd.txt --direction "AI 产品体验师" --output outputs\custom_resume_for_jd.txt
```

Or with inline JD text:

```powershell
python work/custom_resume_generator.py --jd-text "这里粘贴 JD" --direction "产品运营" --output outputs\custom_resume_for_jd.txt
```

The generator currently uses the verified facts above as built-in facts because no original resume file or JD files were present in the source directory.

## Recommended Next Steps

- If the user provides a specific JD, generate a new match report and tailored resume using the calibration rules.
- If the user provides original resume text, replace the built-in facts with parsed resume facts after confirmation.
- If the user wants to raise the Agent / RAG score, ask for or help create a real, demonstrable AI project with RAG or Agent chain, model calls, evaluation metrics, and user or usage evidence.
