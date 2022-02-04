const path = require("path");
const helmet = require("helmet");
const http = require("http");
const express = require("express");

const PORT = parseInt(process.env.PORT) || 3000;

const app = express();
const server = http.createServer(app);

app.use(helmet());
app.use(express.static(path.join(__dirname, "public")));

server.listen(PORT);