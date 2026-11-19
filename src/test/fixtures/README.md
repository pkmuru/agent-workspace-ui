Recorded from the reference Agent Server (`server/`). `send-email-flow.json` holds the
raw HTTP responses of one conversation (people picker, approval, sent), replayed by
`src/test/fakeAgentServer.ts`.

Re-record when the server's behaviour changes:

```bash
cd server
uv run --env-file .env langgraph dev --no-browser                     # terminal 1
ACCESS_TOKEN=<token> uv run python scripts/record_web_fixtures.py   # terminal 2
```
