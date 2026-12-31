import {randomBytes,createHash} from "node:crypto";
const sender=process.argv[2],domain=process.argv[3];
if(!sender||!domain||!/^\S+@\S+$/.test(sender))throw Error("Usage: npm run provision -- tester@example.com import-lab.example.com OR tester@example.com worker-address@example.com");
const id=randomBytes(16).toString("hex"),token=randomBytes(32).toString("hex");
const fixed=domain.includes("@"),subjectTag=fixed?randomBytes(16).toString("hex"):undefined;
console.log("Import address:",fixed?domain:id+"@"+domain);
if(fixed)console.log("Required email subject:",subjectTag);
console.log("Private device access key:",token);
console.log("LAB_MAILBOXES="+JSON.stringify([{id,sender,tokenSha256:createHash("sha256").update(token).digest("hex"),...(fixed?{recipient:domain,subjectTag}:{})}]));
