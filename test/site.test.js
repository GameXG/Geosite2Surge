import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

import { buildGeosite2Surge } from "../src/index.js";
import { buildSite, loadGeneratedLists } from "../src/site.js";

function makeFixture(root) {
  const dataDir = path.join(root, "source");
  const outDir = path.join(root, "data");
  const siteDir = path.join(root, "site");
  fs.mkdirSync(dataDir, { recursive: true });

  fs.writeFileSync(
    path.join(dataDir, "google"),
    [
      "# List of all domains being operated by Google Inc.",
      "include:android",
      "keyword:google",
      "regexp:^g[0-9]+\\.googlevideo\\.com$ @ads"
    ].join("\n"),
    "utf8"
  );
  fs.writeFileSync(
    path.join(dataDir, "android"),
    ["android.com", "full:android.googlesource.com @cn", "play.google.com @-!cn"].join("\n"),
    "utf8"
  );
  fs.writeFileSync(path.join(dataDir, "china"), ["include:android @-!cn"].join("\n"), "utf8");

  return { dataDir, outDir, siteDir };
}

test("builds static panel site alongside Surge rule files", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "geosite2surge-site-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const { dataDir, outDir, siteDir } = makeFixture(root);

  const result = buildGeosite2Surge({
    cwd: root,
    dataDir,
    outDir,
    siteDir,
    repo: "owner/repo",
    branch: "main",
    generatedAt: "2026-12-19T12:34:00.000Z"
  });

  assert.ok(result.site);
  assert.equal(result.site.siteDir, siteDir);
  assert.equal(result.site.lists, result.files);
  assert.ok(fs.existsSync(path.join(siteDir, "index.html")));
  assert.ok(fs.existsSync(path.join(siteDir, "assets", "style.css")));
  assert.ok(fs.existsSync(path.join(siteDir, "assets", "app.js")));
  assert.ok(fs.existsSync(path.join(siteDir, "assets", "favicon.svg")));
  assert.ok(fs.existsSync(path.join(siteDir, "view", "google.html")));
  assert.ok(fs.existsSync(path.join(siteDir, "view", "cn.html")));
  assert.ok(fs.existsSync(path.join(siteDir, "view", "ads.html")));

  const index = fs.readFileSync(path.join(siteDir, "index.html"), "utf8");
  assert.match(index, /Geosite2Surge/);
  assert.match(index, /view\/google\.html/);
  assert.match(index, /data-name="google"/);
  assert.match(index, /2026-12-19 12:34 UTC/);
  assert.match(index, /https:\/\/raw\.githubusercontent\.com\/owner\/repo\/refs\/heads\/main\/data/);
  assert.match(index, /id="g-g"/);

  const google = fs.readFileSync(path.join(siteDir, "view", "google.html"), "utf8");
  const googleText = google.replace(/<wbr>/g, "");
  assert.match(google, /geosite:google/);
  assert.match(google, /List of all domains being operated by Google Inc\./);
  assert.match(googleText, /https:\/\/raw\.githubusercontent\.com\/owner\/repo\/refs\/heads\/main\/data\/google/);
  assert.match(google, /data-copy="https:\/\/raw\.githubusercontent\.com\/owner\/repo\/refs\/heads\/main\/data\/google"/);
  assert.match(googleText, /RULE-SET,https:\/\/raw\.githubusercontent\.com\/owner\/repo\/refs\/heads\/main\/data\/google,PROXY/);
  assert.match(google, /DOMAIN-SUFFIX,android\.com/);
  assert.match(google, /DOMAIN-KEYWORD,google/);
  assert.match(google, /DOMAIN-REGEX,\^g\[0-9\]\+\\\.googlevideo\\\.com\$/);
  assert.match(google, /\.\.\/view\/android\.html/);
  assert.match(google, /data-copy-target="#rules-text"/);

  const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
  assert.match(readme, /打开 Geosite2Surge 面板/);
  assert.match(readme, /https:\/\/owner\.github\.io\/repo\//);
  assert.match(readme, /RULE-SET,https:\/\/raw\.githubusercontent\.com\/owner\/repo\/refs\/heads\/main\/data\/google,PROXY/);
  assert.doesNotMatch(readme, /## Rules/);
  assert.match(readme, /[\d,]+ 条规则/);
});

test("loadGeneratedLists skips iCloud conflict copies and extracts metadata", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "geosite2surge-lists-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dataDir = path.join(root, "data");
  fs.mkdirSync(dataDir, { recursive: true });

  fs.writeFileSync(
    path.join(dataDir, "google"),
    [
      "# List of all domains being operated by Google Inc.",
      "",
      "#include:android",
      "# All .android domains",
      "DOMAIN-SUFFIX,android.com",
      "DOMAIN-SUFFIX,androidify.com",
      "#end include:android",
      "DOMAIN,play.google.com",
      "DOMAIN-KEYWORD,google"
    ].join("\n"),
    "utf8"
  );
  fs.writeFileSync(path.join(dataDir, "google 2"), "DOMAIN-SUFFIX,conflict.example\n", "utf8");
  fs.writeFileSync(path.join(dataDir, "android"), "DOMAIN-SUFFIX,android.com\n", "utf8");

  const lists = loadGeneratedLists(dataDir);
  assert.deepEqual([...lists.keys()].sort(), ["android", "google"]);

  const google = lists.get("google");
  assert.equal(google.rules.length, 4);
  assert.equal(google.typeCounts["DOMAIN-SUFFIX"], 2);
  assert.equal(google.typeCounts["DOMAIN"], 1);
  assert.equal(google.typeCounts["DOMAIN-KEYWORD"], 1);
  assert.deepEqual([...google.includes], ["android"]);
  assert.equal(google.description, "List of all domains being operated by Google Inc.");
});

test("buildSite refuses to clean the data directory", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "geosite2surge-unsafe-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dataDir = path.join(root, "data");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(path.join(dataDir, "google"), "DOMAIN,example.com\n", "utf8");

  assert.throws(() => buildSite({ dataDir, siteDir: dataDir }), /unsafe site directory/);
  assert.ok(fs.existsSync(path.join(dataDir, "google")));
});
