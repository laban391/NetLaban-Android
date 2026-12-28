# NetLaban Android – build from your phone

This project packages the uploaded NetLaban web source in an Android WebView and includes a GitHub Actions workflow that builds a debug APK online.

## Build using only an Android phone

1. Sign in to GitHub or create an account at https://github.com.
2. Create a **new public repository** named `NetLaban-Android` (public makes the initial setup simpler; do not upload private keys or passwords).
3. On the repository page choose **Add file → Upload files**.
4. Upload the *contents* of this ZIP, keeping the folder structure, then commit the files to the `main` branch.
5. Open the repository's **Actions** tab. If prompted, enable workflows.
6. Choose **Build NetLaban APK** → **Run workflow** → **Run workflow**.
7. Wait for the run to finish with a green check. Open the completed run and download the `NetLaban-debug-apk` artifact.
8. Extract the downloaded artifact ZIP and install `app-debug.apk`. Android may ask you to allow installs from your browser or file manager.

## Important notes

- This is a debug APK for testing, not a Play Store release or a signed production build.
- NetLaban uses always-on, layered best-effort player protection: Android WebView Safe Browsing, a curated native ad/pop-under host denylist for resource requests and iframe navigations, disabled popup windows, and the packaged `@jojin1709/iframe-shield` integration with CodeSpecters/TMDB trusted domains. This cannot inspect or block every script or redirect inside a third-party cross-origin player; WebView resource interception also does not see every redirect hop. Provider changes may affect playback.
- The WebView asset loader serves the local app files from a secure appassets origin.
- Third-party streaming services and embedded players may have their own ads, tracking, and terms. This project does not fake ad views, clicks, or completion.
- Confirm that you have distribution and streaming rights for every movie or provider used in NetLaban.
- Any API keys embedded in browser-side JavaScript can be inspected by users. Do not put private secrets in the app source or a public GitHub repository.
