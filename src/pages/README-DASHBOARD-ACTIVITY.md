# LearnXP — Dashboard Activity Update

## What's new
- Weekly activity now reflects real dates stored when a learner completes a lesson or passes a quiz. The previous decorative, hard-coded chart has been removed.
- A daily progress indicator shows whether activity has been recorded today.
- The Continue Learning action selects the next unfinished React Fundamentals lesson and offers the final quiz after the seven learning lessons are complete.
- Course progress ring uses the actual React lesson count.
- Activity dates are saved with the user's existing localStorage progress record and reset with Reset Progress.

## Run locally
```bash
npm install
npm run dev
```

This is a frontend-only educational prototype. Activity is stored in localStorage, not a server. Dependency installation timed out in the generation environment, so a production build could not be verified here; please run the commands above locally.
