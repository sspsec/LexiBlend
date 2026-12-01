# LexiBlend

[English](README.md) | [简体中文](README_CN.md)

**LexiBlend** is a lightweight, privacy-first Chrome extension (Manifest V3) that blends English vocabulary into Chinese web pages so you can acquire words naturally through **contextual reasoning**.

## Why LexiBlend?
Instead of memorizing isolated flashcards, LexiBlend selectively replaces a controlled percentage (default 15%) of Chinese words on the articles you already read with their English counterparts. Surrounding Chinese context guides your brain to infer meanings effortlessly—reinforcing long-term memory.

## Features
- **Built-in CET-4 & CET-6 Wordlists**: 9,225 CET-4 + 8,547 CET-6 clean 2–4 character Chinese-to-English mappings, plus curated high-frequency words.
- **Fast & Non-Intrusive**: Uses an O(N) prefix-Map scanner (skips `<code>`, `<pre>`, `<input>`, `<textarea>`) and supports dynamic SPAs via `MutationObserver`.
- **Interactive Tooltip**: Hover any highlighted word to see the original Chinese meaning, part of speech, **Web Speech API pronunciation (🔊)**, **Mark as Mastered (✓)**, and **Save to Notebook (+)**.
- **Click to Toggle**: Click any blended English word to flip between English and the original Chinese in place.
- **100% Local & Private**: Zero external API calls, zero tracking.

## Installation
1. Clone or download this repository.
2. Open `chrome://extensions/` in Chrome and enable **Developer mode**.
3. Click **Load unpacked** and select the repository folder.

## License
MIT
