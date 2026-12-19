---
name: "find-skills"
description: "Helps discover and install agent skills when the user asks how to do X, looks for a skill for X, or wants to extend capabilities."
---

# Find Skills

This skill helps you discover and install skills from the open agent skills ecosystem (source: vercel-labs/skills).

## When to Use This Skill

Use this skill when the user:

- Asks "how do I do X" where X might be a common task with an existing skill
- Says "find a skill for X" or "is there a skill for X"
- Asks "can you do X" where X is a specialized capability
- Expresses interest in extending agent capabilities
- Wants to search for tools, templates, or workflows
- Mentions they wish they had help with a specific domain (design, testing, deployment, etc.)

## What is the Skills CLI?

The Skills CLI (`npx skills`) is the package manager for the open agent skills ecosystem.

**Key commands:**

- `npx skills find [query] [--owner <owner>]` - Search for skills by keyword, optionally scoped to a GitHub owner
- `npx skills add <package>` - Install a skill from GitHub or other sources
- `npx skills update` - Update all installed skills

**Browse skills at:** https://skills.sh/

## How to Help Users Find Skills

### Step 1: Understand What They Need

Identify the domain, the specific task, and whether it is common enough that a skill likely exists.

### Step 2: Check the Leaderboard First

Check the [skills.sh leaderboard](https://skills.sh/) (ranked by installs). Top web-dev sources: `vercel-labs/agent-skills`, `anthropics/skills` (100K+ installs).

### Step 3: Search for Skills

```bash
npx skills find [query] [--owner <owner>]
```

Examples: React performance → `npx skills find react performance`; PR reviews → `npx skills find pr review`; changelog → `npx skills find changelog`.

### Step 4: Verify Quality Before Recommending

Do not recommend a skill based solely on search results. Verify:

1. **Install count** — prefer 1K+; be cautious under 100.
2. **Source reputation** — official sources (`vercel-labs`, `anthropics`, `microsoft`) are more trustworthy.
3. **GitHub stars** — treat repos with <100 stars with skepticism.

### Step 5: Present Options to the User

Give the skill name and what it does, install count and source, the install command, and a skills.sh link.

```
The "react-best-practices" skill provides React and Next.js performance guidelines from Vercel (185K installs).
Install: npx skills add vercel-labs/agent-skills@react-best-practices
More: https://skills.sh/vercel-labs/agent-skills/react-best-practices
```

### Step 6: Offer to Install

```bash
npx skills add <owner/repo@skill> -g -y
```

`-g` installs globally (user-level), `-y` skips prompts.

## Common Skill Categories

| Category        | Example Queries                          |
| --------------- | ---------------------------------------- |
| Web Development | react, nextjs, typescript, css, tailwind |
| Testing         | testing, jest, playwright, e2e           |
| DevOps          | deploy, docker, kubernetes, ci-cd        |
| Documentation   | docs, readme, changelog, api-docs        |
| Code Quality    | review, lint, refactor, best-practices   |
| Design          | ui, ux, design-system, accessibility     |
| Productivity    | workflow, automation, git                |

## Tips

1. Use specific keywords ("react testing" over "testing").
2. Try alternative terms ("deploy" → "deployment", "ci-cd").
3. Check popular sources: `vercel-labs/agent-skills`, `ComposioHQ/awesome-claude-skills`.

## When No Skills Are Found

Say no matching skill was found, offer to help directly, and suggest creating one with `npx skills init <name>` if the task recurs.