/** Só o que usamos do login do Google (accounts.google.com/gsi/client). */
interface RespostaGoogle {
  access_token: string;
  expires_in: number | string;
  error?: string;
}
interface ClienteGoogle {
  requestAccessToken(op?: { prompt?: string }): void;
}
interface Window {
  google?: {
    accounts: {
      oauth2: {
        initTokenClient(op: {
          client_id: string;
          scope: string;
          callback(r: RespostaGoogle): void;
          error_callback(e: { type: string }): void;
        }): ClienteGoogle;
        hasGrantedAllScopes(r: RespostaGoogle, escopo: string): boolean;
        revoke(token: string, pronto: () => void): void;
      };
    };
  };
}
