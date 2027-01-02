---
paths:
  - "src/**/*.scss"
  - "src/**/*.tsx"
---

# Phone screens

- Portrait. Design for 390 × 844, then check 375 × 548.
- Put the main action where a thumb reaches it. Players who keep score hold real cards in the other hand.
- Buttons and cards are at least 44 × 44 px to touch.
- Keep content clear of the notch and the swipe bar.
- Check both themes. Use the variables in `src/style/theme-vars.scss`, not fixed colours.
- Don't rely on colour alone. Suits need their symbol.
- Every action shows that something is happening, and what to do if the connection drops.
- Leave room for longer text, and for Hebrew, which runs from right to left. Use `margin-inline-start` and similar in new styles. Card corners and numbers don't flip.
