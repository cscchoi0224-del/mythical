export type Creds = {
  deviceId: string;
  userId: string;
  accessToken: string;
  refreshToken: string;
  accessExpiresAt: number;
  captchaToken: string;
  captchaExpiresAt: number;
  captchaAction?: string;
};

export type CloudFile = {
  id: string;
  name: string;
  kind: "drive#file" | "drive#folder";
  size: number;
  modifiedTime: string;
  thumbnailLink: string;
  category: string;
  mimeType: string;
  extension: string;
  duration: number;
  width: number;
  height: number;
  starred: boolean;
  hash?: string;
};

export type PlayChoice = {
  id: string;
  label: string;
  url: string;
  height: number;
  width: number;
  duration: number;
  origin: boolean;
  browserSafe: boolean;
};

export type ApiFail = {
  ok: false;
  code: "api" | "auth" | "captcha";
  message: string;
  captchaUrl?: string;
  captchaToken?: string;
  creds?: Creds;
};

export type Pin = {
  id: string;
  name: string;
  kind: CloudFile["kind"];
  category: string;
  mimeType: string;
  extension: string;
};
