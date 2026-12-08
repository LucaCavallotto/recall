# Recall

Practice quizzes across different subjects, mix questions with Shuffle, or create your own quizzes in Quiz Workshop. Choose how many questions to answer, set your pace, and review your results.

## Start a quiz

1. Choose a quiz on Home, where quizzes are grouped by category. To use your own JSON file, select **Load Quiz**.
2. Choose the number of questions with the slider or the **30 questions**, **50%**, and **100%** presets. The percentages use the available questions in the quiz or selected chapters. **50%** rounds up when the total is odd, and **100%** is the default. Presets that exceed the total or give the same question count are hidden.
3. Leave **Shuffle Questions** enabled for a random question order, or turn it off to follow the quiz order.
4. Choose a time mode and correction mode, then select **Start Quiz**.

### Quiz packs

A quiz pack is a single JSON file with named sub-quizzes. Open a pack from Home or with **Load Quiz**, then choose a sub-quiz to open its setup and see its question count. The back arrow in setup returns to the pack.

To practice several chapters together, choose **Select chapters**, check the chapters you want, then choose **Play selected**. Use **Select all** to include every chapter in the pack. The setup shows the question count for your selection.

When at least one question has a tag, the pack groups every untagged question under **General**. You can play or share **General** like any other sub-quiz in the Home catalog. During play and Shuffle, the source label identifies the pack and its sub-quiz, including **General**.

On Home, a folder icon and a quiz count identify the pack. **Formula 1** is an example with two sub-quizzes and 180 questions.

Select **Edit** in the pack or in setup to edit the entire file in Quiz Workshop. The Preview labels each question with its sub-quiz, and **Play** opens the same pack view so you can test the whole file or one group.

### Share a quiz

Select **Copy quiz link** in the setup header on desktop or above **Edit Questions** and **Start Quiz** at the bottom of setup on mobile. You can also copy the browser address. For a pack, first open setup for the chapter or selection you want to share. The link opens that setup directly, where the recipient can choose their settings and start. Share links are available for the Home catalog. For a local quiz or a Workshop draft, send the JSON file.

Pack links use the same path for all views. For example, `#/pack/f1` opens the Formula 1 pack, `#/pack/f1/all` opens setup for the whole pack, and `#/pack/f1/campioni-del-mondo-piloti` opens setup for that sub-quiz. Single quizzes use links such as `#/quiz/james-bond`.

### Shuffle across subjects

Select **Shuffle** in the Home banner to practice questions from all quizzes available on Home. Choose your question count and settings as usual.

Shuffle randomly selects individual questions without repeating a question within the session. Larger quizzes contribute more questions to the pool; selection is not balanced by subject. Each question shows its source quiz and, for packs, its sub-quiz. This mode always selects randomly, even with **Shuffle Questions** turned off.

New quizzes available on Home are included when you reload the site. Files opened with **Load Quiz** and unsaved Workshop quizzes are not included.

### Time modes

| Mode | How it works |
| --- | --- |
| **None** | No time tracking or limit. |
| **Stopwatch** | Tracks elapsed time without a limit. |
| **Timer** | Counts down from your chosen limit and ends the quiz when time runs out. Moving the timer slider selects this mode automatically. |

If you finish a timed quiz early, results show the time you actually used.

### Correction modes

| Mode | Feedback and editing |
| --- | --- |
| **Instant** (default) | Shows feedback after you submit an answer, then locks it. Explanations appear immediately when available. |
| **Final** | Lets you change answers during the quiz. Feedback and scores appear after finishing. Open responses are self-assessed during review. |

**Self-assess open answers** appears when the quiz or selected chapters include open questions. It is on by default. Turn it off to read the explanations and leave open responses **Not graded**. Open questions then stay outside the score calculation, and an entirely open-ended quiz shows **No score**. Unanswered questions still count as skipped.

## Answer and navigate

Follow the instructions shown for each question:

- **Single choice and True/False**: Select one answer.
- **Multiselect**: Select all applicable answers, then confirm.
- **Matching**: Choose an answer for each item, then confirm.
- **Open response**: Write your answer and confirm. Compare it with the explanation, when provided, and mark it **Correct** or **Incorrect**. In Final mode, do this during review.

Use **Previous** and **Next** to move between questions. In Final mode, flag questions you want to revisit.

On wider desktop screens, the **Quiz Grill** sidebar provides a question map. Click a question to jump to it, drag the sidebar's right edge to resize it, or use its toggle to hide it. Colors indicate the current question and answer status; Final mode hides correctness until submission.

Select **Finish Quiz** on the last question to submit. The confirmation dialog warns you about unanswered questions. The app also asks for confirmation when exiting an active quiz, and the browser warns before reloading or leaving an active quiz or a Workshop containing work. Save Workshop changes before leaving.

### Keyboard shortcuts

Shortcuts apply while taking or reviewing a quiz and are ignored while typing in a text field.

| Key | Action |
| --- | --- |
| **Right / Left Arrow** | Next / previous question |
| **Up / Down Arrow** | Jump backward / forward by 10 questions |
| **1–9** | Select the corresponding answer option, when available |
| **Enter** | Confirm an answer or advance; confirm submission or exit when the dialog is open |
| **Escape** | Exit the quiz, or cancel an open confirmation dialog |
| **Backspace** | Cancel an open confirmation dialog |
| **f** | Flag or unflag a question in Final mode |
| **s** | Show or hide the Quiz Grill |

## Review your results

Results show your score, question counts, and time when enabled. Select **Review All** to inspect your answers and available explanations, or **Review Wrong** to focus on missed and skipped questions.

If you used Final mode with self-assessment enabled, assess your open responses during review to complete your score. Leaving review recalculates the results. Select **Try Again** to repeat the quiz or **Home** to choose another.

The site follows your system's light or dark appearance automatically.

## Create or edit a quiz

Open **Quiz Workshop** from Home to create a quiz, or select **Edit** in quiz setup to edit the selected quiz. You can also drag a JSON file into the open Workshop.

1. Write questions in the **Editor** using the examples below, or open an existing quiz to edit it.
2. Check the **Preview**, which shows the questions and correct answers. On smaller screens, use the Editor and Preview tabs to switch views.
3. Select **Play** to try the quiz as a learner.
4. Enter a filename and select **Save** to keep your quiz as a JSON file. Use **Copy** if you want to copy the quiz instead.

Depending on your browser, Save opens a file picker, downloads the quiz, or saves changes to the file you opened. You can use **Load Quiz** on Home to practice your saved file later. Saving a quiz does not publish it on the website or include it in Shuffle.

If the Workshop shows an error, fix the indicated question before playing, copying, or saving. Save your work before leaving.

### Edit an existing quiz

Load your file with **Load Quiz**, then select **Edit** in setup. You can also select a quiz from Home and choose **Edit** to make your own version.

Imported questions use `@json` blocks, optionally preceded by a sub-quiz directive. Enable **JSON View** in the Preview panel to edit the question wording, options, explanations, or the `pack` field. Keep quotation marks, commas, and brackets in place, then check the Preview and use Play to test your changes.

**Start ID** sets the starting question number for newly written questions. Imported questions keep their numbers; use **Reorder IDs**, when offered, if you want to renumber them in order.

## Write your own questions

Copy an example into the Workshop Editor and replace its content. Separate questions with a blank line. Add an optional explanation after the answer so learners can review it later.

For answers written as numbers, counting starts at **0**: the first option is `0`, the second is `1`, and so on.

### Assign a question to a sub-quiz

Put `@pack Sub-quiz name` immediately above or below the question text, before any type marker or answer options. It works with every question type. Use JSON View for a literal first answer option that starts with `@pack`.

```text
@pack Astronomy
Earth orbits the Sun.
b
1
```

In JSON View, the same tag is a string field on the question, such as `"pack": "Astronomy"`. Omit the field or use an empty string to leave the question untagged. In a mixed pack, Quiz Workshop labels these questions **General** in Preview and keeps them untagged in the saved file. A file with no named tags opens as a regular quiz.

### Single choice

Write the question, at least two answer options on separate lines, and the number of the correct option:

```text
Capital of France?
Paris
Rome
0
Paris is the capital.
```

### True or false

Write `b` below the question, then `1` for True or `0` for False:

```text
Earth orbits the Sun.
b
1
```

### Open response

Write `o` below the question. Add a suggested answer or explanation to help learners assess their response:

```text
Explain gravity.
o
Compare your answer with gravitational attraction.
```

### Multiple answers

Write `m` below the question, list the options, then give the correct option numbers separated by commas. Here, Red and Blue are correct:

```text
Select primary colours.
m
Red
Green
Blue
0,2
```

### Matching

Write `match` below the question. Give each answer option a short label in brackets, then add `--` on its own line. Below that, connect each item to its correct label using `=`:

```text
Match languages.
match
[fp] Functional
[oo] Object oriented
--
Haskell = fp
Java -> oo
Match each language to its paradigm.
```

Use different wording for each answer option. If your questions need blank lines, code examples, or options made entirely of numbers, use **JSON View** to edit an existing quiz with a similar question instead of the short text format.

### Complete quiz example

Copy this entire block into an empty Workshop. It creates a pack with the **Science** sub-quiz and a **General** group for the untagged questions.

```text
Capital of France?
Paris
Rome
0
Paris is the capital.

@pack Science
Earth orbits the Sun.
b
1

@pack Science
Explain gravity.
o
Compare your answer with gravitational attraction.

Select primary colours.
m
Red
Green
Blue
0,2

Match languages.
match
[fp] Functional
[oo] Object oriented
--
Haskell = fp
Java -> oo
Match each language to its paradigm.
```

Enjoy exploring new topics and putting your knowledge to the test.
