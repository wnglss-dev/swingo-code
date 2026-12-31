# Swingo Code

A local browser app for studying one-minute candlesticks. Step through a session, compare the opening range with later closes, and review a candle without seeing the rest of the day.

[Инструкция на русском](README.ru.md) · Prototype 0.2 · Russian interface

## Phone and GitHub Pages

The static demo runs on a mobile browser. Serve this folder as a static site or use GitHub Pages with the default branch and the root folder. Keep all 12 files together. Open the published URL, select **Поток** for a simulation or **Повтор** for replay. Simulated values are generated in the browser every five seconds while the tab is active. No credentials are needed. CSV files are read in the browser. The external TradingView display is optional. The Node.js server, Massive feed and Ollama are unavailable on static hosting.

## Local server

1. Download the source ZIP and extract it. Install Node.js 22.4+ with WebSocket support. No npm install is needed.
2. On Windows, open `START.cmd`. On other systems, run `node server.cjs` from the project directory.
3. Open the printed `http://127.0.0.1` address, including its port. Keep the terminal open. Press Ctrl+C to stop.

The default demo uses synthetic candles and needs no API key. Its last price updates every five seconds. New one-minute candles appear on minute boundaries. The sample cycle restarts after 50 minutes.

## Try the replay

- Select **Повтор** (Replay), then **Открыть CSV** (Open CSV) and choose `example.csv`. All example prices are synthetic.
- Use the slider or **+1 мин** to move through the session. **К 10:15** jumps to 10:15 New York time.
- The 09:30–10:00 range covers 09:30 through 09:59. Only revealed bars contribute. In streaming mode the current candle is excluded from the closed-candle summary.

For your own files use the header `time,open,high,low,close`. Supply positive decimal prices, a single day of consecutive minutes in New York local time and a file of at most 1 MiB. Use 24-hour HH:MM timestamps and a period as the decimal separator.

## Optional integrations

| Feature | Behavior |
| --- | --- |
| File stream | Reads a local `live.csv` next to the server. You provide the updates. Never commit this file. |
| Ollama | The button requests an explanation from a local model. The server supplies up to 20 closed candles and a range summary. Model output can be inaccurate. |
| SPX | Optional Massive WebSocket subscription to A.I:SPX. Requires suitable data rights, credentials and plan. Set MASSIVE_API_KEY in the local environment only. No historical backfill. |
| TradingView | Separate external display widget. No widget data is extracted for replay or AI. |

The server listens on loopback. Keep it local. Do not expose it to the internet. No brokerage connection or order execution is included. The app is an educational prototype. Third-party services and data are subject to their own terms.

## Development

Run `node --test test.cjs live.test.cjs` from the project root. Tests use synthetic data and simulated external services. They do not verify a live subscription or a particular local model.

For a bug report, include the OS, Node.js version, selected tab, steps to reproduce, expected behavior and observed behavior. Use the synthetic sample and remove all credentials, personal information and proprietary data.
