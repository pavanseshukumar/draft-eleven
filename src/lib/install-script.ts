/** Sent when whether the app can be installed has changed. */
export const INSTALL_CHANGED = "installchange";

/** Runs before the app loads, because the browser may offer to install earlier than that, and only once. */
export const CATCH_INSTALL_PROMPT = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.installPrompt=e;dispatchEvent(new Event("${INSTALL_CHANGED}"))});addEventListener("appinstalled",function(){window.installPrompt=null;dispatchEvent(new Event("${INSTALL_CHANGED}"))})`;
