// Opens the finished game, the same file that players would get, and plays a
// short game in Chrome with four simulated phones. YouTube is replaced by yt.js.
const fs = require("fs"), path = require("path"), os = require("os"), dns = require("dns/promises");
const { execFileSync, spawn } = require("child_process"), { createHash } = require("crypto");
const { chromium } = require("playwright-core");
const root = path.join(__dirname, ".."), site = "http://localhost:8080";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const check = (ok, what) => { if (!ok) throw Error("FAILED: " + what); console.log("ok  ", what); };
async function until(what, ok, seconds = 60) {
  for (const end = Date.now() + seconds * 1000; ;) {
    try { if (await ok()) return console.log("ok  ", what); } catch {}
    if (Date.now() > end) throw Error("FAILED, not in time: " + what);
    await sleep(200);
  }
}
async function post(where, body = {}) {
  const res = await fetch(site + "/api/" + where, { method: "POST", body: JSON.stringify(body) });
  if (!res.ok) throw Error(where + ": " + await res.text());
  return res.json();
}
const tv = async () => (await fetch(site + "/api/tv/now")).json();
const phase = name => async () => (await tv()).phase === name;

// Returns what starts the program, from the zip that players download.
function unpack(number) {
  const mac = process.platform === "darwin", name = `${number}/Blind-Test-${mac ? "Mac" : "Windows"}.zip`, zip = path.join(root, name);
  const sum = createHash("sha256").update(fs.readFileSync(zip)).digest("hex");
  check(fs.readFileSync(path.join(__dirname, "sums"), "utf8").split(/\r?\n/).includes(`${sum}  ${name}`), `${name} is the file that was prepared`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "blindtest-"));
  if (!mac) {
    execFileSync("powershell", ["-NoProfile", "-Command", `Expand-Archive -LiteralPath '${zip}' -DestinationPath '${dir}'`]);
    return () => spawn(path.join(dir, "Blind Test Windows", "Blind Test.exe"), { stdio: "ignore" });
  }
  execFileSync("ditto", ["-xk", zip, dir]);
  const app = path.join(dir, "Blind Test Mac", "Blind Test.app");
  execFileSync("codesign", ["--verify", "--deep", "--strict", app]);
  check(true, "the Mac app's signature is intact");
  return () => execFileSync("open", [app]);
}
function close() {
  try {
    if (process.platform === "darwin") execFileSync("pkill", ["-f", "Contents/MacOS/Blind Test"]);
    else execFileSync("taskkill", ["/F", "/IM", "Blind Test.exe"], { stdio: "ignore" });
  } catch {}
}

(async () => {
  let open;
  const number = fs.readFileSync(path.join(__dirname, "version"), "utf8").trim();
  if (process.env.BLINDTEST_PROGRAM) { // to try this script: a copy built with useBrowser=no
    open = () => spawn(process.env.BLINDTEST_PROGRAM, { stdio: "ignore" });
  } else {
    const { address } = await dns.lookup("eu.i.posthog.com");
    check(address === "127.0.0.1", "nothing reaches the game's statistics");
    open = unpack(number);
  }
  const errors = [];
  let browser;
  try {
    open();
    await until(`version ${number} opens`, async () => (await fetch(site + "/api/tv/now")).ok && await (await fetch(site + "/api/app")).text() === "blind-test-" + number);
    if (!process.env.BLINDTEST_PROGRAM) await sleep(5000); // it also opens its page in the computer's browser. The last page opened is in charge

    browser = await chromium.launch({ channel: process.env.BLINDTEST_PROGRAM ? undefined : "chrome", executablePath: process.env.CHROME, args: ["--autoplay-policy=no-user-gesture-required"] });
    const newPage = async (name, where, options = {}) => {
      const context = await browser.newContext({ locale: "en", ...options });
      await context.route(/youtube\.com|ytimg|googlevideo/, r => r.fulfill({ contentType: "text/javascript", body: fs.readFileSync(path.join(__dirname, "yt.js"), "utf8") }));
      const page = await context.newPage();
      page.on("pageerror", e => errors.push(`${name}: ${e.message}`));
      page.on("response", r => { if (r.status() >= 400) errors.push(`${name}: ${r.status()} ${r.url()}`); });
      await page.goto(site + where);
      return page;
    };
    const host = await newPage("game master", "/host"), screen = await newPage("TV", "/tv");
    await host.waitForSelector("#start");
    await screen.waitForSelector("svg");
    const phones = [];
    for (const name of ["Leo", "Zoe", "Hugo", "Nina"]) {
      const phone = await newPage(name, "/", { viewport: { width: 390, height: 780 }, hasTouch: true });
      await phone.fill("#name", name);
      await phone.click("#join .go");
      await phone.waitForSelector("#stars");
      phones.push(phone);
    }
    await until("four phones have joined", async () => (await tv()).players.filter(p => p.connected).length === 4);

    const songs = [["Dancing Queen", "ABBA"], ["Forever Young", "Alphaville"], ["September", "Earth, Wind & Fire"]].map(([title, artist], i) => ({ videoId: "testzzzzzz" + i, title, artist }));
    await post("host/songs", { Songs: songs, Spares: [], Playlist: "Test", AnswerSec: 10, BlockSec: 3, CountSec: 1, ExtraSec: 2, AutoWrong: true, PlayOn: true, Rounds: [] });
    await until("the game can start", async () => { await post("host/start"); return true; });
    const buzz = async i => { await phones[i].waitForSelector("#buzz", { timeout: 30000 }); await phones[i].dispatchEvent("#buzz", "pointerdown"); await until(`${["Leo", "Zoe", "Hugo", "Nina"][i]} buzzed`, phase("buzzed"), 10); };
    const scores = async () => (await tv()).players.map(p => p.score).join(" ");

    await buzz(0);
    check((await tv()).musicOn === false, "the music stops for a buzz");
    await post("host/judge", { Result: "both" });
    await until("title and artist end the song", phase("ended"));
    check(await scores() === "3 0 0 0", "both are worth 3 points");
    await until("the next song starts", async () => { await post("host/next"); return (await tv()).phase === "song"; });

    await buzz(1);
    await post("host/judge", { Result: "wrong" });
    check(await scores() === "3 0 0 0", "a wrong answer is worth nothing");
    await buzz(2);
    await post("host/judge", { Result: "title" });
    await post("host/judge", { Result: "half" });
    await until("the title alone is worth 1 point", async () => await scores() === "3 0 1 0");
    await post("host/skip");
    await until("the last song starts", async () => { await post("host/next"); return (await tv()).songNumber === 3 && (await tv()).phase === "song"; });

    await buzz(3);
    await post("host/judge", { Result: "both" });
    await until("the game ends after the last song", async () => { await post("host/next"); return (await tv()).phase === "final"; });
    check(await scores() === "3 0 1 3", "the final scores are right");
    await sleep(1500);
    check(errors.length === 0, "no errors on any screen" + errors.map(e => "\n      " + e).join(""));
    console.log("\nVersion " + number + " passed.");
  } finally {
    await browser?.close();
    close();
  }
  process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
