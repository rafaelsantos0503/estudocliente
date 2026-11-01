const fs = require("fs")
const path = require("path")

const bindHost = process.env.BIND_HOST || "0.0.0.0"

process.env.HOSTNAME = bindHost
process.env.HOST = bindHost
process.env.PORT = process.env.PORT || "3000"

const standaloneDir = path.join(process.cwd(), ".next", "standalone")
const serverPath = path.join(standaloneDir, "server.js")
const staticSource = path.join(process.cwd(), ".next", "static")
const staticTarget = path.join(standaloneDir, ".next", "static")
const publicSource = path.join(process.cwd(), "public")
const publicTarget = path.join(standaloneDir, "public")

const copyDir = (source, target) => {
  if (!fs.existsSync(source)) return
  fs.rmSync(target, { recursive: true, force: true })
  fs.mkdirSync(target, { recursive: true })
  fs.cpSync(source, target, { recursive: true })
}

if (!fs.existsSync(serverPath)) {
  console.error("Missing standalone server. Run `npm run build` first.")
  process.exit(1)
}

copyDir(staticSource, staticTarget)
copyDir(publicSource, publicTarget)

process.chdir(standaloneDir)
require(serverPath)
