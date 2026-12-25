# Security

Please report problems privately through this repository's Security tab, not in a public issue.

What Canwow sends over the internet:
- Designs, fonts and photos stay on the device.
- Photo search words go to Openverse, and photos load from their hosts.
- The background-removal model downloads once from Hugging Face. Photos are processed on the device.
- If you connect an AI, your request, the design's contents and pictures of the page go to that provider.

On desktop, keys and sign-ins are kept in the system's encrypted storage. On other devices they are forgotten when the app closes. The local AI connection only listens on `127.0.0.1`, needs a token, and refuses requests from web pages.
