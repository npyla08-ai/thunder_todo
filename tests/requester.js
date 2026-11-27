import { Duplex } from "node:stream";
import http from "node:http";
import { app as defaultApp } from "../server/index.js";

class MockSocket extends Duplex {
  _write(chunk, enc, cb) {
    cb();
  }
  _read() {}
  destroy() {}
}

export function makeRequester(targetApp = defaultApp) {
  return {
    async request(path, { method = "GET", body, token, headers: customHeaders = {} } = {}) {
      return new Promise((resolve, reject) => {
        try {
          const socket = new MockSocket();
          const req = new http.IncomingMessage(socket);
          req.method = method;
          req.url = path.startsWith("/api") ? path : `/api${path}`;
          req.headers = {
            host: "localhost",
            ...customHeaders
          };
          if (token) {
            req.headers.authorization = `Bearer ${token}`;
          }

          let payload = undefined;
          if (body !== undefined) {
            payload = typeof body === "string" ? body : JSON.stringify(body);
            req.headers["content-type"] = req.headers["content-type"] || "application/json";
            req.headers["content-length"] = Buffer.byteLength(payload);
          }

          const res = new http.ServerResponse(req);
          res.assignSocket(socket);

          let raw = "";
          const origWrite = res.write.bind(res);
          const origEnd = res.end.bind(res);

          res.write = function (chunk, ...args) {
            if (chunk) raw += chunk.toString();
            return origWrite(chunk, ...args);
          };

          res.end = function (chunk, ...args) {
            if (chunk) raw += chunk.toString();
            origEnd(chunk, ...args);
            let parsed = null;
            try {
              parsed = JSON.parse(raw);
            } catch {
              parsed = raw;
            }
            resolve({ status: res.statusCode, data: parsed, headers: res.getHeaders() });
          };

          targetApp(req, res);

          if (payload !== undefined) {
            req.push(payload);
          }
          req.push(null);
        } catch (err) {
          reject(err);
        }
      });
    }
  };
}
