jest.mock("expo-modules-core",()=>({requireOptionalNativeModule:()=>({
 readEmailMailbox:jest.fn(async()=>null),
 writeEmailMailbox:jest.fn(async()=>{}),
 clearEmailMailbox:jest.fn(async()=>{})
})}));
import {decodeMailbox,encodeMailbox} from "../mailboxStorage";
const origin="https://example.com";
const token="a".repeat(64);
const enrollment={token,address:"import+"+"b".repeat(32)+"@example.com",verificationAddress:"import+verify-"+"c".repeat(32)+"@example.com",expiresAt:"2027-01-01T00:00:00Z"};
test("restores verified and pending credentials without changing mailbox identity",()=>{
 expect(decodeMailbox(origin,encodeMailbox(origin,{token}))).toEqual({token,enrollment:undefined});
 expect(decodeMailbox(origin,encodeMailbox(origin,{token,enrollment}))).toEqual({token,enrollment});
});
test("rejects corrupt credentials or credentials for another endpoint",()=>{
 expect(()=>decodeMailbox("https://other.example",encodeMailbox(origin,{token}))).toThrow();
 expect(()=>decodeMailbox(origin,"not json")).toThrow();
 expect(()=>encodeMailbox(origin,{token:"short"})).toThrow();
 expect(()=>encodeMailbox(origin,{token,enrollment:{...enrollment,token:"d".repeat(64)}})).toThrow();
});
