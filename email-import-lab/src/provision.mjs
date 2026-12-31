import {randomBytes,createHash} from "node:crypto";
const sender=process.argv[2],domain=process.argv[3];
if(!sender||!domain||!/^\S+@\S+$/.test(sender))throw Error("Usage: npm run provision -- tester@example.com import-lab.example.com");
const id=randomBytes(16).toString("hex"),token=randomBytes(32).toString("hex");
console.log("Import address:",id+"@"+domain);
console.log("Private device access key:",token);
console.log("LAB_MAILBOXES="+JSON.stringify([{id,sender,tokenSha256:createHash("sha256").update(token).digest("hex")}]));
