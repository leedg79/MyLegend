// 브라우저에는 process 가 없으므로 엔진이 읽는 환경 변수 자리를 만들어 둔다.
if (typeof globalThis.process === 'undefined') globalThis.process = { env: {} };
globalThis.process.env ??= {};
