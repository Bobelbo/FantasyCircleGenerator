const path = require("path");
const helmet = require("helmet");
const http = require("http");
const express = require("express");

const PORT = parseInt(process.env.PORT) || 3000;

const app = express();

app.use(helmet())
app.use(express.static(path.join(__dirname, "public")));
app.use(
    helmet.contentSecurityPolicy({
        useDefaults: false,
        directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", "https://cdn.jsdelivr.net/npm/@svgdotjs/svg.js@3.0/dist/svg.min.js"],
            objectSrc: ["'none'"],
            upgradeInsecureRequests: ["https://cdn.jsdelivr.net/npm/@svgdotjs/svg.js@3.0/dist/svg.min.js"],
        },
    })
);

const server = http.createServer(app);
server.listen(PORT);