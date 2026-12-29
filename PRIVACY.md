# Privacy Policy

- **Local-First Operation**: DSH Colab Manager runs strictly on your local machine inside DeepSeek Harness. It has no backend server of its own and sends no telemetry, analytics, chat content, or model inputs/outputs to any third party.
- **Google Communication**: Network requests are sent solely to Google's official endpoints (`colab.research.google.com`, `oauth2.googleapis.com`) through the official `google-colab-cli` authenticated session that you explicitly authorize.
- **Credential Storage**: Credentials are managed exclusively by `google-colab-cli` in your operating system's secure keyring (macOS Keychain) or Google ADC.
- **Local Settings & Cache**: Non-sensitive preferences (UI language, default GPU preference, manual estimate inputs, status bar toggle, and non-secret diagnostic logs) are stored locally in the DSH plugin data directory under your OS user profile and can be cleared anytime from the Settings panel.
- **Multi-Account Isolation**: Switching or signing out of a Google account immediately clears cached quota, runtime, and diagnostic snapshots from memory and disk.
