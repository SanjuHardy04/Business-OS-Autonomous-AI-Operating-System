# PROJECT RULES — Coding Standards & Conventions

> These rules apply to ALL code written in this project. Every session must follow them.

---

## LANGUAGE & TYPESCRIPT

- **TypeScript strict mode** — always
- **No `any`** — use `unknown` or proper types
- **No `as unknown`** — fix the type properly
- **No non-null assertions (`!`)** — use optional chaining `?.` or nullish coalescing `??`
- **`const` over `let`** — never `var`
- **Named exports** — prefer over default exports
- **Zod for all external input** — API payloads, env vars, user input

## CODE STYLE

- **No comments** unless explicitly asked
- **Self-documenting code** — clear variable/function names
- **4-space indentation** (consistent with existing code)
- **File naming:** kebab-case for files, camelCase for variables/functions, PascalCase for components/classes

## ARCHITECTURE

- **Frontend:** React 19 + Vite 6 + Tailwind 4 + Zustand
- **Backend:** Hono 4 + tsx runtime
- **Database:** Drizzle ORM + Postgres (Supabase fallback)
- **Validation:** Zod schemas at API boundaries
- **Storage:** Local-first (`~/.business-os/`), encrypted at rest

## DEPENDENCY RULES

- **NEVER install packages without founder approval**
- Check existing deps in `package.json` before suggesting new ones
- Prefer built-in solutions over new dependencies
- If a package is needed, explain WHY and WHAT version

## FILE OPERATIONS

- **Read before edit** — always read a file before modifying
- **No blind overwrites** — preserve existing code, make surgical edits
- **Co-locate types** — keep types near their usage, no global `types.ts`
- **Barrel files (`index.ts`)** only when module is stable

## GIT RULES

- **No commits without explicit approval**
- **No `git reset --hard`** or `git clean -fd` without confirmation
- **No force pushes** without explicit approval
- Write clear commit messages matching repo style

## API DESIGN

- **RESTful conventions** — proper HTTP methods and status codes
- **Zod validation** on all request bodies
- **Typed errors** — no `catch(e: any)`
- **Structured responses** — consistent JSON shape

## SECURITY

- **Never expose secrets** in code or logs
- **Zod validate all external input**
- **Encrypted storage** for API keys (AES-256-GCM)
- **No secrets in .env** committed to git

## SKILL GATE — AI Tool Suggestion Protocol

- **I never auto-run any skill or tool** without explicit Boss approval
- **After every task**, I may *propose* running a skill with:
  - **What** the skill is and what it does
  - **Why** it's relevant to what was just built
  - **How** it works (what it checks, analyzes, or tests)
- Boss says yes/no. Only then I run it.
- This applies to all skills: `/cso`, `/review`, `/design-review`, `/benchmark`, `/plan-eng-review`, `/qa`, `/investigate`, etc.
- This rule is permanent. Not removable unless Boss explicitly says so.

## SESSION MEMORY — Cross-Session Continuity

- **No static memory files** — I analyze the project fresh each session
- `PROJECT_MEMORY.md`, `.opencode/PROJECT_RULES.md`, `.opencode/BUILD_STATUS.md` exist as reference but I don't treat them as canonical
- I read actual source files, configs, and git state to understand current state
- At end of each session: update `SESSION_CONTEXT.md` with what happened, decisions made, next steps
- The 66-system roadmap (`MISSING_FEATURES_TODO.md`) is the master plan — I reference this

## BUILD PROCESS

- **One system at a time** — complete before starting next
- **Founder approval required** before each build
- **Explain what you're building** — then wait for approval
- **Update MISSING_FEATURES_TODO.md** after each completed system
- **Update SESSION_CONTEXT.md** at end of each session

## TESTING

- **Type check** after changes: `npm run lint`
- **Test manually** when possible
- **Edge cases:** empty arrays, zero values, missing data, network failures
- **Error boundaries** — handle failures gracefully

## PERFORMANCE

- **Lazy load** heavy components
- **Memoize** expensive computations
- **Avoid inline styles** — use Tailwind classes
- **Optimize images** — proper sizing, format, lazy loading

## ACCESSIBILITY

- **Semantic HTML** — proper elements, not divs for everything
- **Keyboard navigation** — all interactive elements focusable
- **ARIA labels** — where semantic HTML isn't enough
- **Color contrast** — minimum 4.5:1 ratio
