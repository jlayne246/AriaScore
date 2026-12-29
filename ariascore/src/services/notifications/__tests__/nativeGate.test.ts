jest.mock('expo',()=>({requireOptionalNativeModule:()=>null}));
jest.mock('react-native',()=>({Platform:{OS:'android'}}));
jest.mock('expo-notifications',()=>{throw new Error('Native notifications must not be imported on an older build');});
import { notificationAvailable,notificationAPI,reminderPermission,startReminderRuntime } from '../native';
test('old binaries fail closed without evaluating the absent native package',async()=>{
  expect(notificationAvailable).toBe(false);
  expect(await notificationAPI()).toBeNull();
  expect(await reminderPermission(true)).toBe('unavailable');
  expect(typeof await startReminderRuntime(()=>{},()=>true)).toBe('function');
});
