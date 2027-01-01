// 말씀의숲에 함께 있는 사람들을 잇는 WebSocket
import { createServer } from 'node:http';
import { attach } from '../server/live.js';

const server = createServer((_req, res) => res.writeHead(426).end());
attach(server);
export default server;
