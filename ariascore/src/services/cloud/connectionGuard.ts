import AsyncStorage from "@react-native-async-storage/async-storage";
/** Until backup format preserves cloud IDs, refuse destructive library replacement
 * while connected. Explicit disconnect preserves remote data and pending work. */
export async function requireCloudDisconnected():Promise<void>{
  const raw=await AsyncStorage.getItem("ariascore.cloud.library.binding.v1");
  if(raw&&JSON.parse(raw).enabled)throw new Error("Disconnect Cloud & Sync before replacing or resetting the library. Cloud files will remain unchanged.");
}
