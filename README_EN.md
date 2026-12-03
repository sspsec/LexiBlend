# LexiBlend

[简体中文](README.md) | [English](README_EN.md)

**LexiBlend** is a lightweight, privacy-first Chrome extension (Manifest V3) that blends English vocabulary into Chinese web pages so you can acquire words naturally through **contextual reasoning**.

## Preview

| Inline Hover Card (Notion Style) | Extension Popup |
| :---: | :---: |
| ![Hover Card](docs/after.jpg) | ![Popup](docs/popup.png) |

## Why LexiBlend?
Instead of memorizing isolated flashcards, LexiBlend selectively replaces a controlled percentage (default 15%) of Chinese words on the articles you already read with their English counterparts. Surrounding Chinese context guides your brain to infer meanings effortlessly—reinforcing long-term memory.

## Features
- **Built-in CET-4, CET-6 & IELTS Wordlists**: 9,225 CET-4 + 8,547 CET-6 + 7,184 IELTS clean 2–4 character Chinese-to-English mappings, plus curated high-frequency words.
- **Fast & Non-Intrusive**: Uses an O(N) prefix-Map scanner (skips `<code>`, `<pre>`, `<svg>`, `<figcaption>`, `<input>`, `<textarea>`) and supports dynamic SPAs via `MutationObserver`.
- **Adaptive Dark / Light Theme**: Automatically adapts both inline highlights and the frosted-glass tooltip to your OS theme and the current webpage's background luminance.
- **Natural Pronunciation & Interactive Tooltip**: Hover any highlighted word to see the original Chinese meaning, part of speech, **real-voice pronunciation (with natural TTS fallback)**, **Mark as Mastered (✓)**, and **Save to Notebook (+)**.
- **Click to Toggle**: Click any blended English word to flip between English and the original Chinese in place.
- **100% Local & Private**: Zero tracking, zero data collection.

## Installation
1. Clone or download this repository.
2. Open `chrome://extensions/` in Chrome and enable **Developer mode**.
3. Click **Load unpacked** and select the repository folder.

## Community
- [LINUX DO](https://linux.do/) — Thanks to the LINUX DO community for support and feedback.

## License
MIT
