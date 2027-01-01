from pathlib import Path

manager_path = Path("bot-manager.js")
app_path = Path("src/App.jsx")
css_path = Path("src/styles.css")

for p in (manager_path, app_path, css_path):
    if not p.exists():
        raise SystemExit(f"Missing file: {p}")

manager = manager_path.read_text()
app = app_path.read_text()
css = css_path.read_text()

# 1. Fix Pathfinder's ESM import.
old_import = "import { pathfinder, Movements, goals } from 'mineflayer-pathfinder';"
new_import = """import pathfinderPlugin from 'mineflayer-pathfinder';

const { pathfinder, Movements, goals } = pathfinderPlugin;"""

if old_import in manager:
    manager = manager.replace(old_import, new_import, 1)
elif new_import not in manager:
    raise SystemExit("Could not identify the Pathfinder import. No files changed.")

# 2. Add session-only authentication settings to each bot.
old_entry = "const entry = { bot, status: 'CONNECTING', movements: null, roaming: false };"
new_entry = """const authInput = input.auth || {};
        const entry = {
          bot,
          status: 'CONNECTING',
          movements: null,
          roaming: false,
          auth: {
            enabled: authInput.enabled === true,
            password: String(authInput.password || '').slice(0, 128),
            registerCommand: String(
              authInput.registerCommand || '/register {password} {password}'
            ).slice(0, 160),
            loginCommand: String(
              authInput.loginCommand || '/login {password}'
            ).slice(0, 160),
            registerSent: false,
            loginSent: false,
            lastSentAt: 0
          }
        };"""

if old_entry in manager:
    manager = manager.replace(old_entry, new_entry, 1)
elif "registerCommand: String(" not in manager:
    raise SystemExit("Could not identify the bot entry code. No files changed.")

# 3. Add chat prompt detection.
event_anchor = "bot.on('playerJoined', () => this.publishPlayersThrottled());"
auth_event = """bot.on('messagestr', message => {
      this.handleAuthPrompt(username, entry, message);
    });
    """
if auth_event.strip() not in manager:
    if event_anchor not in manager:
        raise SystemExit("Could not identify the bot event section. No files changed.")
    manager = manager.replace(event_anchor, auth_event + event_anchor, 1)

# Add the handler before publishPlayersThrottled().
handler_anchor = "  publishPlayersThrottled() {"
handler = r"""  handleAuthPrompt(username, entry, message) {
    const auth = entry.auth;
    if (!auth?.enabled || !auth.password) return;

    const text = String(message || '')
      .replace(/§[0-9a-fk-or]/gi, '')
      .toLowerCase()
      .slice(0, 500);

    const registerPrompt =
      /\b(register|registration|create an account|sign up)\b/.test(text);

    const loginPrompt =
      /\b(login|log in|log-in|authenticate|enter your password|please login)\b/.test(text);

    let command = null;

    if (registerPrompt && !auth.registerSent) {
      command = auth.registerCommand;
      auth.registerSent = true;
    } else if (loginPrompt && !auth.loginSent) {
      command = auth.loginCommand;
      auth.loginSent = true;
    }

    if (!command) return;

    if (Date.now() - auth.lastSentAt < 5000) return;

    const safeCommand = command
      .replaceAll('{password}', auth.password)
      .trim();

    if (
      !safeCommand.startsWith('/') ||
      /[\r\n]/.test(safeCommand) ||
      safeCommand.length > 200
    ) {
      this.log(`${username}: invalid authentication command configuration.`, 'warning');
      return;
    }

    auth.lastSentAt = Date.now();

    try {
      entry.bot.chat(safeCommand);
      this.log(`${username}: authentication command submitted.`);
    } catch {
      this.log(`${username}: authentication command could not be sent.`, 'warning');
    }
  }

"""
if "  handleAuthPrompt(username, entry, message) {" not in manager:
    if handler_anchor not in manager:
        raise SystemExit("Could not find the handler insertion point. No files changed.")
    manager = manager.replace(handler_anchor, handler + handler_anchor, 1)

# 4. Add authentication settings to the React form.
old_state = (
    "const [connectForm, setConnectForm] = useState("
    "{ count: 2, prefix: 'NIGHTFALL', gapSeconds: 5, authorized: false });"
)
new_state = """const [connectForm, setConnectForm] = useState({
    count: 2,
    prefix: 'NIGHTFALL',
    gapSeconds: 5,
    authorized: false,
    authEnabled: false,
    authPassword: '',
    registerCommand: '/register {password} {password}',
    loginCommand: '/login {password}'
  });"""

if old_state in app:
    app = app.replace(old_state, new_state, 1)
elif "authPassword: ''" not in app:
    raise SystemExit("Could not find the connect form state. No files changed.")

# 5. Send auth settings with the connection request.
old_payload = """      gapSeconds: Number(connectForm.gapSeconds)
    }, () => setBusyConnect(false));"""
new_payload = """      gapSeconds: Number(connectForm.gapSeconds),
      auth: {
        enabled: connectForm.authEnabled === true,
        password: connectForm.authPassword,
        registerCommand: connectForm.registerCommand,
        loginCommand: connectForm.loginCommand
      }
    }, () => {
      setBusyConnect(false);
      setConnectForm(old => ({ ...old, authPassword: '' }));
    });"""

if old_payload in app:
    app = app.replace(old_payload, new_payload, 1)
elif "enabled: connectForm.authEnabled === true" not in app:
    raise SystemExit("Could not find the connection payload. No files changed.")

# 6. Insert authentication UI after the authorization checkbox.
auth_ui = r"""
        <div className="auth-config">
          <div className="auth-heading">
            <div>
              <b>Automatic server authentication</b>
              <small>Detect common register and login prompts.</small>
            </div>
            <label className="auth-toggle">
              <input
                type="checkbox"
                checked={connectForm.authEnabled}
                onChange={event => setConnectForm(old => ({
                  ...old,
                  authEnabled: event.target.checked
                }))}
              />
              <span>Enable</span>
            </label>
          </div>

          {connectForm.authEnabled && (
            <>
              <div className="field">
                <label>Authentication password</label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={connectForm.authPassword}
                  onChange={event => setConnectForm(old => ({
                    ...old,
                    authPassword: event.target.value
                  }))}
                  placeholder="Password for your test accounts"
                />
              </div>

              <div className="field">
                <label>Registration command</label>
                <input
                  value={connectForm.registerCommand}
                  onChange={event => setConnectForm(old => ({
                    ...old,
                    registerCommand: event.target.value
                  }))}
                />
                <small>Use {`{password}`} wherever the password belongs.</small>
              </div>

              <div className="field">
                <label>Login command</label>
                <input
                  value={connectForm.loginCommand}
                  onChange={event => setConnectForm(old => ({
                    ...old,
                    loginCommand: event.target.value
                  }))}
                />
              </div>
            </>
          )}
        </div>
"""

if "Automatic server authentication" not in app:
    checkbox_anchor = (
        '<span>I own this server or have explicit permission to run these test clients.</span>'
    )
    if checkbox_anchor not in app:
        raise SystemExit("Could not find the authorization checkbox. No files changed.")
    app = app.replace(checkbox_anchor, checkbox_anchor + "\n" + auth_ui, 1)

# 7. Add the visual styling.
auth_css = """
/* NIGHTFALL automatic authentication */
.auth-config {
  margin: 22px 0;
  padding: 18px;
  border: 1px solid rgba(57, 255, 136, .25);
  border-radius: 12px;
  background: rgba(57, 255, 136, .035);
}
.auth-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 14px;
}
.auth-heading b,
.auth-heading small {
  display: block;
}
.auth-heading b {
  color: #39ff88;
}
.auth-heading small,
.auth-config .field small {
  display: block;
  margin-top: 5px;
  color: #8b9b91;
  font-size: 12px;
}
.auth-toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #39ff88;
  cursor: pointer;
}
.auth-config input:focus {
  border-color: #39ff88;
  box-shadow: 0 0 0 2px rgba(57, 255, 136, .12);
}
"""

if "/* NIGHTFALL automatic authentication */" not in css:
    css += "\n" + auth_css

# Write only after all expected anchors have been found.
manager_path.write_text(manager)
app_path.write_text(app)
css_path.write_text(css)

print("NIGHTFALL authentication update applied.")
print("Updated: bot-manager.js, src/App.jsx, src/styles.css")
