---
name: app-design-genre
description: Use when starting or restyling a mobile app's look, writing a design.md or design language, or when an app looks generic, cheap, AI-made or "like every other app", or the only direction given is "clean and modern".
---

# App design genre

An app looks cheap when it has no point of view: a gradient from one kind of app, emoji from another, stat cards from a third. Pick one genre, follow its rules, then own one thing nobody else has.

Method adapted from Buildercult's free Premium App Playbook.

## 1. Pick one genre, by what the user does

| Genre | People open it to… | Rules | Stand out with |
|---|---|---|---|
| **Quiet** | get something done: planner, finance, travel, tools | Neutral background, one accent, type does the work, big number with small label, space | One moment worth a screenshot |
| **Character** | come back daily: habits, learning, wellness | A character with real moods, curves, a bold colour you own, big celebrations | A job and a story for the character |
| **Atmosphere** | step into a mood: sleep, focus, meditation | Full-screen image, drawn scene or 3D, dark or soft, slow motion, few words, sound as design | One material used everywhere |
| **Data** | read their life as numbers: fitness, sleep tracking, money | One hero number, colour carries meaning, rings over tables, numbers that roll | Saying what the number means |
| **Loud** | show their taste: social, events, creators | Huge type, the user's content is the design, themes to pick, copy with personality | Chaos on top, a strict grid underneath |

Don't blend two. Choose by the task, not by taste: an app opened to finish a job is Quiet even if you love mascots. If two fit, ask what the user would miss most: the result (Quiet), the feeling (Atmosphere), the companion (Character), the number (Data) or showing it off (Loud).

## 2. Find the gap

Look at real screens from five leading apps in the category: App Store pages, or screenshots the user supplies. List what all five do the same. Then name one thing none of them owns: a colour, a material, a character or a moment. If you can't look at any, label the gap and section 3 of design.md "unchecked guess", and list the five apps to look at.

## 3. Write design.md

REQUIRED sections, with **Genre** and **Signature** first:

1. **Genre**, and why it fits what the user does
2. **Signature**: the one thing we own, and the three or more places it appears
3. **What rivals all do** that we don't
4. Colour tokens with a meaning for each
5. Type scale that grows with Dynamic Type, one family unless the project's tokens name more
6. Spacing (4, 8, 16, 24, 32) and one corner radius
7. Motion: things settle, nothing pops in; Reduce Motion version
8. Icons: one set
9. Voice: three words and five example lines
10. The empty screen, the error and the win, each written out. The win is the moment the app did its job; if nobody is looking then, show it at the next open
11. Sound and haptics, or "none"
12. Accessibility: text contrast of at least 4.5:1, VoiceOver, never colour alone
13. Home Screen surfaces: widget, then notification, if people mostly want one fact or one tap from the app

Build with the user's or project's own design tokens. If the genre points elsewhere, such as a dark sleep app against light tokens, still use the tokens and end with one question about the conflict.

For an app used at a glance, design the widget first, the notification second and the app last, whatever the order in the file. A widget gets one number and one action.

## 4. Check each screen before shipping

- One job and one hero element
- Every colour has a meaning
- No emoji or gradient standing in for a decision
- Copy a person would say: "You set this rule yesterday", not "Access denied"
- Without the signature it would look generic

For native feel, check on a real phone: the back swipe follows your finger, tapping the current tab scrolls to the top, a half-pulled sheet returns, buttons react on touch down. Then use the installed iOS or React Native design skill for the platform's details.
