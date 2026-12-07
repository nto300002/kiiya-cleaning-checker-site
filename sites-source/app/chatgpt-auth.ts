export {
  appSessionPath,
  getAuthenticatedUser,
  googleSignInPath,
  requireAuthenticatedUser,
  safeRelativeReturnPath,
  signOutPath,
  type AuthenticatedUser,
} from "./auth";
import {
  appSessionPath,
  getAuthenticatedUser,
  requireAuthenticatedUser,
  signOutPath,
  type AuthenticatedUser,
} from "./auth";

export type ChatGPTUser = AuthenticatedUser;
export const getChatGPTUser = getAuthenticatedUser;
export const requireChatGPTUser = requireAuthenticatedUser;
export const chatGPTSignInPath = appSessionPath;
export const chatGPTSignOutPath = signOutPath;
