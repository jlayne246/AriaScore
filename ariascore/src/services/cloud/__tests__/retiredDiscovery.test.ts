import AsyncStorage from "@react-native-async-storage/async-storage";
import {discoveryEnabled,setDiscovery} from "../autoPreferences";

jest.mock("@react-native-async-storage/async-storage",()=>({
  __esModule:true,default:{getItem:jest.fn(async()=>"true"),setItem:jest.fn(async()=>{})},
}));
const binding={accountId:"test",rootId:"test-root"};
test("old Drive Inbox preferences never re-enable discovery",async()=>{
  expect(await discoveryEnabled(binding)).toBe(false);
  expect(AsyncStorage.getItem).not.toHaveBeenCalled();
});
test("cannot enable retired Drive inbox; disabling clears the old flag",async()=>{
  await expect(setDiscovery(binding,true)).rejects.toThrow("retired");
  expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  await setDiscovery(binding,false);
  expect(AsyncStorage.setItem).toHaveBeenCalledWith(expect.stringContaining(":discovery"),"false");
});
