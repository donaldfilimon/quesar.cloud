import { useMemo, useState } from "react";
import { createFileRoute } from "@/framework/router";
import { CodeBlock } from "@/components/site/lab";
import { HeroStatus, TruthList, PageClose, PageHero, Section, Surface } from "@/components/site";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { integrityRules } from "@/lib/mlai/categories/site-copy";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/skill-creator")({
  head: () =>
    pageHead(
      "skill-creator — MLAI",
      "Browser composer for a SKILL.md preview and this site's integrity rules.",
    ),
  component: SkillCreatorPage,
});

function SkillCreatorPage() {
  const [name, setName] = useState("site-integrity");
  const [purpose, setPurpose] = useState(
    "Ship the company site without breaking Apple framing or provenance tags.",
  );
  const skill = useMemo(
    () => `---
name: ${name || "untitled"}
description: ${purpose || "Describe the skill."}
---

# ${name || "untitled"}

${purpose}

## Integrity
- Use the approved Apple sentence only.
- Tag figures measured / target / reported.
- ABI is nightly Rust. Do not mix Zig-era claims.
- Do not invent WDBX recall, QPS, or latency.
`,
    [name, purpose],
  );

  return (
    <>
      <PageHero
        title="The same rules this site is written under."
        lede="Browser composer for a SKILL.md preview and this site's integrity rules."
      >
        <HeroStatus status="current" />
      </PageHero>
      <Section title="A skill file, in the browser.">
        <div className="grid gap-4 lg:grid-cols-2">
          <Surface>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="skill-name">Name</FieldLabel>
                <Input
                  id="skill-name"
                  value={name}
                  onChange={(event) => setName(event.target.value.slice(0, 64))}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="skill-purpose">Purpose</FieldLabel>
                <Textarea
                  id="skill-purpose"
                  className="min-h-28"
                  value={purpose}
                  onChange={(event) => setPurpose(event.target.value.slice(0, 280))}
                />
              </Field>
            </FieldGroup>
          </Surface>
          <CodeBlock code={skill} label="SKILL.md" />
        </div>
      </Section>
      <Section title="Site integrity rules.">
        <TruthList items={integrityRules} />
      </Section>
      <PageClose
        primary={{ to: "/plugins", label: "Plugins" }}
        next={[
          { to: "/docs", label: "Docs", body: "The same integrity language, as articles." },
          { to: "/apps", label: "Apps", body: "Other surfaces that follow these rules." },
        ]}
      />
    </>
  );
}
