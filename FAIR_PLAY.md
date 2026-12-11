# Fair Play Lab: scope and limits

This document distinguishes the public Fair Play principles that informed the project from the checks that actually exist in this browser-only prototype.

## What public Chess.com material says

The official pages describe a high-level process, not a reproducible algorithm:

- Fair Play review combines statistical automation with human review in cases that need it. The public article describes many game-related factors and patterns rather than a single accuracy threshold.
- A high accuracy score in one game is not, by itself, proof of cheating. Decisions concern multiple signals and context.
- Rules depend on the format. Live games do not allow outside assistance; Daily chess has limited exceptions for non-engine resources; puzzles and games against computer opponents have different rules.
- The detailed detection methods are not public. This project does not infer or claim to reproduce them.

Official references:

1. [Cheating and Fair Play on Chess.com](https://www.chess.com/cheating)
2. [What do I need to know about Fair Play on Chess.com?](https://support.chess.com/en/articles/8568369-what-do-i-need-to-know-about-fair-play-on-chess-com)
3. [What counts as cheating on Chess.com?](https://support.chess.com/en/articles/8583921-what-counts-as-cheating-on-chess-com)

The pages above are the source for the public-policy summaries; they were consulted on 2026-12-09, and their content and rules can change. The main Fair Play article displayed an update date of 2026-08-25 when reviewed. Read the current official pages for authoritative guidance.

## What this prototype does

The Fair Play Lab is exposed through the existing Alpha Dev Mode sequence (`DEVMODE`). It runs locally and automatically; no manual "check" button is required.

### 1. Move-log integrity replay

After a move, undo, or new game, the Lab replays the current move list from the initial position and checks that:

- each move is legal and belongs to the side to move;
- capture, promotion, castling, and SAN metadata agree with the replay;
- the final board, side, castling/en-passant state, move counters, and repetition history agree with the live game.

This catches ordinary internal inconsistencies. It is not tamper-proof: the browser, JavaScript state, and local files are controlled by the user, so a client-only replay cannot establish a secure record.

### 2. Automatic local move review

For each human move in Dev Mode, a dedicated Web Worker invokes this project's own chess engine. It searches legal alternatives at a deliberately shallow depth, bounded to 18,000 nodes and about 160 ms per position. The UI shows the played move's evaluation gap from the best alternative found by that bounded search.

The categories are only for training and are derived from the local engine's approximate centipawn gap:

- up to 20 cp: **one of the top local options**;
- 21–80 cp: **close to the local leader**;
- 81–200 cp: **a higher-evaluated alternative exists**;
- over 200 cp: **a notable evaluation gap**.

Only complete comparisons with more than one legal move contribute to the average and close-to-leader percentage. Forced moves and partial searches are excluded. The review may be shallow or inaccurate; it is not Stockfish and does not provide a probability, risk score, accusation, or verdict about conduct.

### 3. Neutral visibility notes

While Dev Mode is active, `visibilitychange` and window `blur`/`focus` events during a started, unfinished game add a local note. The Lab combines overlapping blur/hidden events into one open note and closes it on the first visible/focused event. This lets it note some switches to another window that do not fire `visibilitychange`, but browsers cannot reliably tell the cause: it may be another tab/window, minimizing, a system dialog, browser chrome, or a broadcast. Events can be missed or falsely noted. It never pauses a game and never triggers a penalty.

## What it cannot do

This project currently has no accounts, online opponents, server-side move stream, cross-game history for review, device/process inspection, outside-engine detection, identity or network signals, human moderation, appeals workflow, or enforcement. It cannot know why a move was played or whether help was used. The current chess game is against a local computer opponent, not a rated Chess.com match.

Review data is held in page memory for the current game; it is not uploaded. Game-result statistics and preferences use this browser's `localStorage` as documented in the README.

## Design rule

Never interpret a good move, engine similarity, high accuracy, visibility event, or local analysis label as proof of cheating or proof of fair play. This prototype is a transparent learning/debugging tool only. A faithful platform-level Fair Play system would require server-controlled games, large and representative data, secure telemetry, privacy and appeals policies, calibrated analysis, and trained human review—none of which this static site provides.
