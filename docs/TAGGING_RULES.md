# Tagging Rules

## 1. Tag Namespaces

### user_tags

User-defined and immediately confirmed.

Examples:

```text
shade
walking-comfort
spatial-rhythm
```

### agent_suggested_tags

Suggested by an Agent.

Default status:

```text
pending
```

They require user confirmation before becoming confirmed tags.

### system_tags

Derived from workflow state.

Examples:

```text
pending-routing
pending-review
digest-eligible
digested
archived
```

### relationship_tags

Represent possible connections between topics.

Examples:

```text
related:environmental-psychology
related:photography
related:experience-design
```

Default status:

```text
pending
```

They require user confirmation.

## 2. User Customization

Users may configure:

* allowed namespaces
* tag vocabulary
* custom content types
* whether Agent suggestions are enabled
* whether Agent tags require confirmation
* whether relationship tags are enabled
* whether tag aliases are enabled

## 3. Tag Safety

Tags must never:

* rewrite source content
* promote suggestions to facts
* silently assign relationship tags
* expose private topics in shareable exports
* bypass review status

## 4. Planned Interactions

```text
add tag: <tag>
suggest tags for latest capture
accept tag: <tag>
reject tag: <tag>
list pending tags
```

## 5. Digest Use

Digest may:

* display confirmed user tags
* display pending Agent-suggested tags separately
* display relationship suggestions separately
* exclude private relationship tags from shareable output
