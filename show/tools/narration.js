/* tools/narration.js — every spoken line of the film (English).
 *
 *   id     n01…   (also the file name voice/lines/<id>.wav)
 *   scene  1…13
 *   who    'narrator' (Piper en_US ryan high) | 'robot' (ryan medium, +3 semitones)
 *   text   what the subtitle shows
 *   say    (optional) what the TTS actually says (spelling for acronyms, product names)
 *   at     start of the line, in frames after the first frame of its scene (0-based).
 *          Lines without `at` are laid out automatically behind the previous line
 *          (tools/make-timeline.js) with `gap` frames of pause (default 36).
 *
 * Facts only from the fact sheet (see DECISIONS.md). No prices, no benchmarks.
 */
'use strict';
const N = 'narrator', R = 'robot';
const L = (id, scene, who, text, extra = {}) => Object.assign({ id, scene, who, text }, extra);

module.exports = [
  // ---- 1  The cursor wakes up
  L('n01', 1, N, 'This is Claude.'),
  L('n02', 1, N, "He's small."),
  L('n03', 1, N, "He's orange."),
  L('n04', 1, R, 'Hello.'),
  L('n05', 1, N, "Yes, he's named after the thing he explains."),
  L('n06', 1, N, "We'll try to keep the two apart."),

  // ---- 2  The map
  L('n07', 2, N, 'Claude lives in many places.'),
  L('n08', 2, N, 'On a phone. On a tablet. On a laptop.'),
  L('n09', 2, N, 'In a browser. In a terminal. In your editor.'),
  L('n10', 2, R, 'On my way.'),
  L('n11', 2, N, 'Also in Slack, Excel, PowerPoint, Word and Outlook.', { say: 'Also in Slack, Excel, PowerPoint, Word, and Outlook.' }),
  L('n12', 2, N, "And for developers, there's an API.", { say: "And for developers, there's an A P I." }),
  L('n13', 2, N, 'Conversations, projects, memory and settings sync across devices.'),
  L('n14', 2, N, "Let's start with the app."),

  // ---- 3  The chat app
  L('n15', 3, N, 'First stop: the Claude app.'),
  L('n16', 3, N, 'On the web, at claude.ai.', { say: 'On the web, at claude dot A I.' }),
  L('n17', 3, N, 'On the desktop: macOS, Windows, and Linux in beta.', { say: 'On the desktop: mac O S, Windows, and Linux in beta.' }),
  L('n18', 3, N, 'On your phone: iOS and Android.', { say: 'On your phone: I O S and Android.' }),
  L('n19', 3, N, 'On an iPad, you run the iOS app. iPadOS 18 or newer.', { say: 'On an iPad, you run the I O S app. iPad O S eighteen, or newer.' }),
  L('n20', 3, N, 'Start a conversation on your phone.'),
  L('n21', 3, N, 'Claude, take it to the desktop.'),
  L('n22', 3, R, 'All aboard.'),
  L('n23', 3, N, 'Same conversation. Same projects. Same memory.'),
  L('n24', 3, N, 'Inside the chat: memory, projects, and artifacts.'),
  L('n25', 3, N, "And a small menu you'll want to remember."),

  // ---- 4  The model menu
  L('n26', 4, N, 'Next to the send button sits a small menu.'),
  L('n27', 4, N, 'Model. Effort. Thinking.'),
  L('n28', 4, N, 'Claude, open the menu.'),
  L('n29', 4, R, 'Opening.'),
  L('n30', 4, N, 'Now flip the switch.'),
  L('n31', 4, R, 'Flip.'),
  L('n32', 4, N, 'Honest moment: in this film, Claude flips the switches himself.'),
  L('n33', 4, N, 'In a real chat, you click the model menu yourself.'),
  L('n34', 4, N, 'Next to the send button. Not on the robot.'),

  // ---- 5  The model family
  L('n35', 5, N, 'Claude comes in sizes. Four you can pick.'),
  L('n36', 5, N, 'Haiku. Sonnet. Opus. Fable.'),
  L('n38', 5, N, "Claude, switch to Haiku. We're sorting filenames."),
  L('n39', 5, R, 'Haiku.'),
  L('n40', 5, N, 'Haiku 4.5 is the smallest and fastest.'),
  L('n41', 5, N, 'Built for high volume, quick replies, and helper jobs.'),
  L('n42', 5, N, 'Claude, switch to Sonnet 5.5. Everyday work.'),
  L('n43', 5, R, 'Sonnet.'),
  L('n44', 5, N, 'Sonnet 5.5 is the versatile one. Fast, capable, good at code.'),
  L('n45', 5, N, 'It shines when you can describe the task precisely.'),
  L('n46', 5, N, 'Claude, switch to Opus 5.5. The bug is subtle.'),
  L('n47', 5, R, 'Opus.'),
  L('n48', 5, N, 'Opus 5.5 reasons deeper. Subtle bugs, unfamiliar domains, architecture.'),
  L('n49', 5, N, 'Claude, switch to Fable 5.1. This one is a marathon.'),
  L('n50', 5, R, 'Fable.'),
  L('n51', 5, N, 'Fable 5.1 is the most capable widely available model.'),
  L('n52', 5, N, 'For the hardest, longest jobs. It takes longer.'),
  L('n53', 5, N, "There's also Mythos 5.1. You can't select it.", { say: "There's also Mithos 5.1. You can't select it." }),
  L('n54', 5, N, 'Only selected organisations use it. Project Glasswing.'),
  L('n56', 5, N, 'The point: the right size. Not always the biggest.'),

  // ---- 6  Effort
  L('n58', 6, N, 'Effort is a dial.'),
  L('n59', 6, N, 'Click the model name, then choose Effort.'),
  L('n60', 6, N, 'Five positions: Low, Medium, High, Extra high, Max.'),
  L('n61', 6, N, 'Claude, turn the dial.'),
  L('n62', 6, R, 'Turning.'),
  L('n63', 6, N, 'Low is quick, but less thorough.'),
  L('n64', 6, N, 'Medium suits routine work. It stretches your usage.'),
  L('n65', 6, N, 'High is the recommended default for most models.'),
  L('n66', 6, N, 'Extra high is for long coding and agentic tasks.'),
  L('n67', 6, N, 'Max goes for the deepest reasoning.'),
  L('n68', 6, R, 'I see everything.'),
  L('n69', 6, N, 'More effort means more thorough, and slower.'),
  L('n70', 6, N, 'And you reach your usage limit sooner.'),
  L('n71', 6, N, 'Turn it up when work is hard. Down when it is routine.'),

  // ---- 7  Thinking, and changing your mind
  L('n72', 7, N, 'Thinking is a separate setting.'),
  L('n73', 7, N, 'On Sonnet 5.5, Opus 5.5, Fable 5.1: always on.'),
  L('n74', 7, N, 'On other models, there is an Extended toggle.'),
  L('n75', 7, N, 'Change model, effort or thinking at any point.'),
  L('n76', 7, N, 'The change applies from the next reply.'),
  L('n77', 7, R, 'Next reply. Got it.'),
  L('n78', 7, N, 'Start with the defaults. Then turn the dials.'),

  // ---- 8  Claude Code
  L('n79', 8, N, 'Then there is Claude Code. One engine, many windows.'),
  L('n80', 8, N, 'The terminal. VS Code, and Cursor. JetBrains.', { say: 'The terminal. V S Code, and Cursor. JetBrains.' }),
  L('n81', 8, N, 'The Code tab in the desktop app. The web. The mobile app.'),
  L('n82', 8, R, 'Window hopping.'),
  L('n83', 8, N, 'Your CLAUDE.md, settings and MCP servers work everywhere.', { say: 'Your claude dot M D, settings and M C P servers work everywhere.' }),
  L('n84', 8, N, 'In Claude Code, /model switches the model.', { say: 'In Claude Code, slash model switches the model.' }),
  L('n85', 8, N, 'Hand a session over: Remote Control, Dispatch, or teleport.'),
  L('n86', 8, N, 'Routines run in the cloud, even when your computer is off.'),
  L('n87', 8, N, 'There are scheduled tasks, loops, and GitHub Actions.'),
  L('n88', 8, N, 'Or mention @Claude in Slack.', { say: 'Or mention at Claude in Slack.' }),
  L('n89', 8, N, 'And the Agent SDK builds your own agents.', { say: 'And the Agent S D K builds your own agents.' }),

  // ---- 9  Claude Design
  L('n90', 9, N, 'Claude Design makes things you can show.'),
  L('n91', 9, N, 'Prototypes, slides, one-pagers. Describe it, then refine it.'),
  L('n92', 9, N, 'Ask for changes in the conversation. It updates.'),
  L('n99', 9, R, 'Eyes apart. Eyes together.'),
  L('n93', 9, N, 'Export to PowerPoint, PDF, or HTML.', { say: 'Export to PowerPoint, P D F, or H T M L.' }),
  L('n94', 9, N, 'Or hand it to Claude Code.'),
  L('n96', 9, N, 'Since 16 September, it works inside any conversation.'),
  L('n97', 9, N, "That's in beta, on paid plans."),
  L('n98', 9, N, 'Claude Docs and Claude Slides launched the same day.'),

  // ---- 10  What used to be Cowork
  L('n100', 10, N, 'You may remember Cowork.'),
  L('n101', 10, N, 'It began as a research preview in January.'),
  L('n102', 10, N, 'Since 16 September, Cowork is just Claude.'),
  L('n103', 10, N, 'No new name. The brand is meant to disappear.'),
  L('n104', 10, N, 'It merged with chat, into one Claude.'),
  L('n105', 10, N, 'Hand over a task. Close the laptop.'),
  L('n106', 10, R, 'Closing.'),
  L('n107', 10, N, 'It keeps working in the background.'),
  L('n108', 10, N, 'Recurring work, connectors, and skills come with it.'),
  L('n109', 10, N, 'Claude decides what a task needs.'),
  L('n110', 10, N, 'Pro and Max first. More plans later.'),
  L('n111', 10, R, 'Still working.'),

  // ---- 11  Switch quiz
  L('n112', 11, N, 'Quiz time. Claude picks the model, and the effort.'),
  L('n113', 11, N, 'Task one: sort a pile of filenames.'),
  L('n114', 11, R, 'Haiku. Low.'),
  L('n115', 11, N, 'Correct. Small job, small model.'),
  L('n116', 11, N, 'Task two: find a subtle bug.'),
  L('n117', 11, R, 'Opus. High.'),
  L('n118', 11, N, 'Good. Subtle bugs need deeper reasoning.'),
  L('n119', 11, N, 'Task three: draft the weekly update.'),
  L('n120', 11, R, 'Sonnet. Medium.'),
  L('n121', 11, N, 'Fine. Everyday work, routine effort.'),
  L('n122', 11, N, 'Task four: a long, hard job. Days of agent work.'),
  L('n123', 11, R, 'Fable. Extra high.'),
  L('n124', 11, N, 'Bold. Long run, big model, high effort.'),
  L('n125', 11, N, 'Rule of thumb: start with the defaults.'),
  L('n126', 11, N, 'Skipped files? Raise effort. Still wrong? Pick a larger model.'),

  // ---- 12  How this film was made
  L('n127', 12, N, 'This film is 100 web pages.'),
  L('n128', 12, N, 'Every frame is a screenshot. The clock is set by hand.'),
  L('n129', 12, N, 'Forty times a second.'),
  L('n130', 12, N, 'Of course, there were bugs. Here is a real one.'),
  L('n131', 12, N, 'Red means broken. One line fixes it.'),
  L('n132', 12, N, 'Rendered again. Green.'),
  L('n133', 12, N, 'The voice is synthetic. The music is math.'),
  L('n134', 12, N, 'It needed a human with an idea.'),

  // ---- 13  The prompt
  L('n135', 13, N, 'That is all. Claude, back to the prompt.'),
  L('n136', 13, R, 'Okay.'),
  L('n137', 13, R, 'So... what will you ask?', { say: 'So. What will you ask?' }),
];
