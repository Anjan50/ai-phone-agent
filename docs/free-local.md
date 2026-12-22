# Free, on your own computer

Talk to the assistant through your microphone with no phone number, cloud account or card. The AI, the listening and the
voices all run on your machine. It needs a graphics card with about 8 GB of memory.

1. Install [Ollama](https://ollama.com), which runs the AI model.
2. Install the speech libraries, see what will be downloaded, then go ahead:

   ```powershell
   pip install -r requirements-local.txt
   python -m app.cli local
   python -m app.cli local --yes
   ```

3. Set these in `.env` and restart the app:

   ```
   LLM_PROVIDER=ollama
   LLM_MODEL=phone-agent-local
   STT_PROVIDER=whisper
   TTS_PROVIDER=piper
   ```

4. Open the Simulator, leave "Talk with my microphone" ticked, press **Call** and speak.

A small local model makes more mistakes than Claude, so use this to try and shape the product, not to answer customers.
The booking rules are enforced by the app either way: a wrong model can't overbook or book outside opening hours.
