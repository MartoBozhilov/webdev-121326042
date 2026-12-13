# UI checklist

<!-- Exercise 4 hands this in. Tick an item only when you have checked it, and replace
     the "how I checked" line with what you actually did. An unticked box is not a
     failure: it is a gap you then write into READINESS.md. A ticked box you cannot
     demonstrate at the defence is worse than an unticked one. -->

"Modern" is not a style. It is a short list of things a user notices when they are
missing: the screen tells you what is happening, you can get through it with a keyboard,
the text is readable, and nothing jumps around while it loads.

## Layout and typography

- [x] **One spacing scale and one type scale.** Sizes come from a small set of design tokens, not from numbers typed where they were needed.
  - how I checked: all colours, spaces, font sizes and radii are variables in `web/src/tokens.css`; searched `web/src` for `px` and hex colours outside that file: no colours; the remaining pixel values are 1–3 px borders and offsets, the 20 px spinner, and layout sizes (grid column minimums, the 440 px sign-in box, textarea and loading-box heights), none of them spacing or type.
- [x] **Responsive at 380, 768 and 1280 pixels wide.** No horizontal scrollbar, no text running under another element.
  - how I checked: Playwright at 380, 768 and 1280 px compared `scrollWidth` with `clientWidth` on Labs and Lab detail: no overflow at any width. ![Labs at 380 px](screenshots/labs-380.png) ![Labs at 768 px](screenshots/labs-768.png) ![Lab detail at 380 px](screenshots/lab-detail-380.png)
- [x] **Nothing jumps while the page loads.** Images and cards reserve their space before their content arrives.
  - how I checked: there are no images; the loading state keeps a minimum height of 72 px, and a reload keeps the previous list on screen while it refreshes (`StateView` only shows the spinner when there is no data yet). Watched a reload with the request slowed by 1.5 s.

## The four states, on every screen

A screen that only handles "it worked" is a screen that lies to the user on the day it matters.

- [x] **Loading.** Something tells the user the app is working, within about 100 ms.
  - how I checked: the spinner and "Loading labs…" render on the same frame as the request starts; captured with the API slowed by 1.5 s. ![Loading](screenshots/labs-loading.png)
- [x] **Empty.** The screen says what this list is for and what to do next, instead of showing nothing.
  - how I checked: filtered for 400 seats; Lab detail on a day with no free slots; My bookings with none. ![Empty](screenshots/labs-empty.png) ![No free slots](screenshots/lab-detail-empty.png)
- [x] **Error.** A sentence a person can read. Never a raw JSON body, never a stack trace, never just "Error".
  - how I checked: made `/api/labs` answer 500 in Playwright; the screen shows the server's sentence and a Try again button. `web/src/api.js` turns a network failure and every status into a sentence. ![Error](screenshots/labs-error.png)
- [x] **Success.** The user can see that what they did took effect, without reloading the page to find out.
  - how I checked: booking from the assistant and from Lab detail shows a green "Booked …" message and the slot turns taken; cancelling shows "Cancelled …" and the list refreshes. ![Booked](screenshots/lab-detail-booked.png)

## Keyboard and accessibility

- [x] **The main flow works with the keyboard alone.** Sign in, do the core action, sign out, without touching the mouse.
  - how I checked: Playwright typed the e-mail and password and pressed Enter to sign in; the first Tab stop is "Skip to content"; slots, Book, Cancel and Sign out are native buttons and links reachable with Tab and pressed with Enter or Space.
- [x] **The focused element is visible.** A `:focus-visible` outline that is not switched off.
  - how I checked: `:focus-visible { outline: 3px solid var(--color-focus) }` in `app.css`; Playwright read the computed outline of the focused input as `solid 3px`. ![Focus on the date field](screenshots/lab-detail-380.png)
- [x] **Text contrast is at least 4.5:1.** Name the tool you measured with.
  - how I checked: axe-core 4 (`color-contrast` rule) on Labs, Lab detail and My bookings reported no violations; the token pairs are listed with their ratios at the top of `tokens.css` (lowest: 5.8:1, error text on its background), checked with the WebAIM Contrast Checker.
- [x] **Every input has a label** a screen reader reads, not just placeholder text.
  - how I checked: every input is inside `Field`, which renders `<label htmlFor>`; there are no placeholders; axe-core `label` rule: no violations.
- [x] **The page has a correct `<title>` and `lang`.**
  - how I checked: `<html lang="en">` in `web/index.html`; the title changes per screen ("Profile · Lab Booking" read by Playwright).
- [x] **Touch targets are at least 44 pixels.**
  - how I checked: `--touch-target: 44px` is the min-height of buttons, inputs, links in the nav and slots; Playwright found no button, input, select or `.btn` link shorter than 44 px at 380 px.

## The model feature

- [x] **It shows that it is thinking.** A model call is slow and a free service may have been asleep; a frozen button is the worst possible answer.
  - how I checked: the button changes to "Thinking…" and is disabled, and a spinner says "Thinking… this can take a few seconds."; captured with the request slowed. ![Thinking](screenshots/assistant-thinking.png)
- [x] **It shows when it failed,** and the rest of the screen still works.
  - how I checked: with the assistant request answering 503, the screen says "The assistant could not answer: …" and the three lab cards below stay usable. When the model itself fails, the server's fallback is labelled with the reason. ![Failed](screenshots/assistant-failed.png) ![Fallback](screenshots/assistant-fallback.png)
- [x] **The user can tell the model's suggestion from a fact.** It is labelled as a suggestion, not presented as data the app knows.
  - how I checked: a model answer carries the purple badge "AI suggestion: check before booking"; a fallback carries "Rule-based suggestion"; nothing is booked until the member presses Book this.

## Decisions

- [x] **Dark mode, or a written decision not to have one.**
  - what I decided and why: no dark mode in this version. The deadline left time for one well-checked palette, not two; the tokens make it a single `@media (prefers-color-scheme: dark)` block later.

## Evidence

<!-- Screenshots of at least the four states of one screen, and of the model feature
     thinking and failing. A link to them is enough; they do not have to be in the repo. -->
All screenshots are in `docs/screenshots/`, taken with Playwright (Chromium) on 2026-12-12 against the production build.

![Labs, success](screenshots/labs-1280.png)
![Labs, loading](screenshots/labs-loading.png)
![Labs, empty](screenshots/labs-empty.png)
![Labs, error](screenshots/labs-error.png)
![Assistant thinking](screenshots/assistant-thinking.png)
![Assistant failed](screenshots/assistant-failed.png)
