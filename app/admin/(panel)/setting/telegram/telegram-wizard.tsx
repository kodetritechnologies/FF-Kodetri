"use client";

import { useEffect, useState } from "react";
import Swal from "sweetalert2";
import { confirmDialog, toast } from "@/lib/confirm";
import type { TelegramView } from "@/lib/telegram";
import {
  checkTelegramChatAction,
  disconnectTelegramAction,
  saveTelegramChatAction,
  saveTelegramTokenAction,
  sendTelegramTestAction,
} from "../actions";

const STEPS = ["Get Token", "Enter Token", "Chat ID"];

export function TelegramWizard({
  initial,
  siteName,
  readOnly,
}: {
  initial: TelegramView;
  siteName: string;
  readOnly: boolean;
}) {
  // Someone who already connected a bot starts on the last step.
  const [step, setStep] = useState(initial.chatId ? 2 : 0);
  const [connected, setConnected] = useState(Boolean(initial.chatId));
  const [hasToken, setHasToken] = useState(initial.hasToken);
  const [botUsername, setBotUsername] = useState(initial.botUsername);
  const [tokenValue, setTokenValue] = useState("");
  const [tokenError, setTokenError] = useState("");
  const [chatId, setChatId] = useState(initial.chatId);
  const [chatError, setChatError] = useState("");
  const [manual, setManual] = useState(false);
  const [detected, setDetected] = useState(false);
  const [busy, setBusy] = useState(false);

  // On the last step, ask Telegram every 3 seconds whether the person has written to the bot.
  const polling = step === 2 && !manual && !chatId && hasToken && !readOnly;
  useEffect(() => {
    if (!polling) return;
    let stopped = false;
    const check = async () => {
      const result = await checkTelegramChatAction().catch(() => null);
      if (stopped || !result) return;
      if (!result.ok && result.message) {
        setChatError(result.message);
        setManual(true);
      } else if (result.chatId) {
        setChatId(result.chatId);
        setDetected(true);
      }
    };
    void check();
    const timer = window.setInterval(check, 3000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [polling]);

  async function next() {
    if (step === 0) {
      setStep(1);
      return;
    }
    if (step === 1) {
      // A saved token may be kept by leaving the box empty.
      if (!tokenValue.trim() && hasToken) {
        setStep(2);
        return;
      }
      if (!tokenValue.trim()) {
        setTokenError("Please enter your Bot Token to proceed.");
        return;
      }
      setBusy(true);
      const result = await saveTelegramTokenAction(tokenValue).catch(() => ({
        ok: false,
        message: "Network error. Could not connect to the server.",
        botUsername: undefined,
      }));
      setBusy(false);
      if (!result.ok) {
        setTokenError(result.message);
        return;
      }
      setTokenError("");
      setHasToken(true);
      setBotUsername(result.botUsername ?? "");
      setTokenValue("");
      // A new bot needs its chat found again.
      setChatId("");
      setConnected(false);
      setDetected(false);
      setStep(2);
      return;
    }
    if (!chatId.trim()) {
      setChatError("Please enter your Chat ID.");
      return;
    }
    setBusy(true);
    const result = await saveTelegramChatAction(chatId).catch(() => ({
      ok: false,
      message: "Network error. Could not connect to the server.",
    }));
    setBusy(false);
    if (!result.ok) {
      setChatError(result.message);
      return;
    }
    setChatError("");
    setConnected(true);
    toast("success", result.message);
  }

  async function sendTest() {
    setBusy(true);
    const result = await sendTelegramTestAction().catch(() => ({
      ok: false,
      message: "Network error. Could not connect to the server.",
    }));
    setBusy(false);
    if (result.ok) toast("success", result.message);
    else
      void Swal.fire({
        icon: "error",
        title: "Not sent",
        text: result.message,
        confirmButtonColor: "#1c4179",
      });
  }

  async function disconnect() {
    if (
      !(await confirmDialog({
        title: "Disconnect Telegram?",
        text: "Notifications stop going to Telegram until you connect a bot again.",
        confirmText: "Disconnect",
        danger: true,
      }))
    )
      return;
    await disconnectTelegramAction();
    setConnected(false);
    setHasToken(false);
    setBotUsername("");
    setChatId("");
    setStep(0);
    toast("success", "Telegram disconnected.");
  }

  const nextLabel = step === 0 ? "I have my Token" : step === 1 ? "Next" : "Save Configuration";

  return (
    <div className="row justify-content-center">
      <div className="col-lg-8">
        <h3 className="mb-4">Telegram Notification Setup</h3>
        <div className="card shadow-sm border-0 rounded-3">
          <div className="card-header card-header-dark">
            <h5 className="mb-0">
              <i className="bi bi-telegram me-2" aria-hidden="true" /> Connect Your Telegram Bot
            </h5>
          </div>
          <div className="card-body p-4 p-md-5">
            <div className="tg-progress">
              <div
                className="progress"
                role="progressbar"
                aria-label="Setup progress"
                aria-valuenow={step * 50}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div className="progress-bar tg-progress-bar" style={{ width: `${step * 50}%` }} />
              </div>
              <div className="tg-steps">
                {STEPS.map((label, index) => (
                  <div key={label} className={`tg-step ${index <= step ? "is-active" : ""}`}>
                    <div className="tg-step-number">{index + 1}</div>
                    {label}
                  </div>
                ))}
              </div>
            </div>

            {step === 0 ? (
              <div>
                <h5 className="fw-bold mb-3 text-center">Create your Telegram Bot</h5>
                <div className="tg-instructions">
                  <p className="mb-2">
                    To send notifications, you first need to create a bot on Telegram.
                  </p>
                  <ol className="mb-0 ps-3">
                    <li className="mb-2">
                      Click the button below to open <strong>BotFather</strong> on Telegram.
                    </li>
                    <li className="mb-2">
                      Send the command <code>/newbot</code> and follow the prompts to name your bot.
                    </li>
                    <li>
                      Once created, BotFather will give you an <strong>HTTP API Token</strong>. Copy
                      it.
                    </li>
                  </ol>
                </div>
                <div className="text-center mt-4">
                  <a
                    href="https://t.me/botfather"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn tg-button px-4 py-2"
                  >
                    <i className="bi bi-robot me-2" aria-hidden="true" /> Open BotFather
                  </a>
                </div>
              </div>
            ) : null}

            {step === 1 ? (
              <div>
                <h5 className="fw-bold mb-3 text-center">Enter your Bot Token</h5>
                <div className="tg-instructions">
                  Paste the <strong>HTTP API Token</strong> you just copied from BotFather below. It
                  should look something like this:
                  <br />
                  <code>1234567890:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw</code>
                </div>
                <div className="mb-2">
                  <label htmlFor="telegramToken" className="form-label fw-semibold">
                    Bot Token <span className="text-danger">*</span>
                  </label>
                  <input
                    id="telegramToken"
                    type="password"
                    autoComplete="off"
                    className={`form-control form-control-lg ${tokenError ? "is-invalid" : ""}`}
                    placeholder={
                      hasToken
                        ? `Saved${botUsername ? ` (@${botUsername})` : ""} — leave empty to keep`
                        : "Paste your token here..."
                    }
                    value={tokenValue}
                    readOnly={readOnly}
                    onChange={(event) => {
                      setTokenValue(event.target.value);
                      setTokenError("");
                    }}
                  />
                  {tokenError ? <div className="invalid-feedback">{tokenError}</div> : null}
                </div>
              </div>
            ) : null}

            {step === 2 ? (
              <div>
                <h5 className="fw-bold mb-3 text-center">Connect Your Chat</h5>
                <div className="tg-instructions">
                  <p className="mb-2">
                    Now we need to know where the bot should send the messages.
                  </p>
                  <ol className="mb-0 ps-3">
                    <li className="mb-2">
                      Search for the bot you just created on Telegram
                      {botUsername ? (
                        <>
                          {" "}
                          (
                          <a
                            href={`https://t.me/${botUsername}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            @{botUsername}
                          </a>
                          )
                        </>
                      ) : null}{" "}
                      and click <strong>Start</strong>.
                    </li>
                    <li>
                      Your Chat ID will be detected <strong>automatically</strong>. Just wait a
                      moment after clicking Start.
                    </li>
                  </ol>
                </div>
                <div className="mb-2">
                  <label htmlFor="telegramChatId" className="form-label fw-semibold">
                    Your Chat ID
                  </label>
                  <div className="input-group has-validation">
                    <input
                      id="telegramChatId"
                      type="text"
                      className={`form-control form-control-lg ${chatError ? "is-invalid" : ""}`}
                      placeholder="Waiting for auto-detection..."
                      value={chatId}
                      readOnly={!manual || readOnly}
                      onChange={(event) => {
                        setChatId(event.target.value.trim());
                        setChatError("");
                      }}
                    />
                    {!readOnly ? (
                      <button
                        type="button"
                        className="btn btn-outline-secondary"
                        title="Enter manually"
                        aria-label="Enter manually"
                        onClick={() => setManual(true)}
                      >
                        <i className="bi bi-pencil" aria-hidden="true" />
                      </button>
                    ) : null}
                    {chatError ? <div className="invalid-feedback">{chatError}</div> : null}
                  </div>
                  {polling ? (
                    <div className="form-text text-info mt-2">
                      <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />{" "}
                      Listening for your message on Telegram...
                    </div>
                  ) : null}
                  {detected ? (
                    <div className="form-text text-success mt-2">
                      <i className="bi bi-check-circle me-1" aria-hidden="true" /> Chat ID detected
                      automatically!
                    </div>
                  ) : null}
                </div>
                {connected ? (
                  <div
                    className="alert alert-success d-flex align-items-center mb-0 mt-3"
                    role="status"
                  >
                    <i className="bi bi-check-circle-fill me-2 fs-5" aria-hidden="true" />
                    <div>
                      Your website <strong>{siteName}</strong> is currently connected and receiving
                      notifications! New inquiries, support tickets and other notifications now
                      arrive here.
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {!readOnly ? (
              <div className="d-flex justify-content-between mt-5 pt-3">
                {step > 0 ? (
                  <button
                    type="button"
                    className="btn btn-secondary px-4"
                    disabled={busy}
                    onClick={() => setStep(step - 1)}
                  >
                    Back
                  </button>
                ) : null}
                <button
                  type="button"
                  className="btn btn-primary px-4 ms-auto"
                  disabled={busy}
                  onClick={() => void next()}
                >
                  {busy ? (
                    <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                  ) : null}
                  {nextLabel}
                  {step < 2 ? <i className="bi bi-arrow-right ms-1" aria-hidden="true" /> : null}
                </button>
              </div>
            ) : null}

            {connected && !readOnly ? (
              <div className="text-center mt-4 pt-3">
                <button
                  type="button"
                  className="btn btn-outline-info btn-sm"
                  disabled={busy}
                  onClick={() => void sendTest()}
                >
                  <i className="bi bi-send me-1" aria-hidden="true" /> Send Test Message
                </button>
                <p className="text-body-secondary small mt-2 mb-1">
                  Send a test notification to verify your current setup.
                </p>
                <button
                  type="button"
                  className="btn btn-link btn-sm text-danger"
                  onClick={() => void disconnect()}
                >
                  Disconnect Telegram
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
