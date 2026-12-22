import { isDocumentScannerAvailable, scanDocuments, cancelDocumentScannerOpening } from "../../native/AriaScoreDocumentScanner";
import Slider from "@react-native-community/slider";
import FilteredPageImage from "../FilteredPageImage";
import { scanFilters, scanFilterMatrix, type ScanFilter } from "../../src/services/images/colorFilters";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator, Alert, AppState, FlatList, Image, Modal, Platform, ScrollView,
  StyleSheet, Text, TextInput, TouchableOpacity, View, useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as DocumentPicker from "expo-document-picker";
import * as FS from "expo-file-system/legacy";
import { Camera, useCameraDevice, useCameraPermission, usePhotoOutput } from "react-native-vision-camera";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "../../utils/theme/useAppTheme";
import { createScannedScore, inspectScanPage, validateScanBatch, MAX_SCAN_BYTES, MAX_SCAN_PAGES, type ScanPage } from "../../src/services/scanning/scanPdf";

type Result = { uri: string; originalFilename: string };
type Props = { initialMode: "camera" | "photos"; onClose: () => void; onComplete: (result: Result) => void };
type ReviewPage = ScanPage & { id: string };
type IconName = React.ComponentProps<typeof Ionicons>["name"];
const removeTemp = (uri: string) => FS.deleteAsync(uri, { idempotent: true }).catch(() => {});
const report = (e: unknown) => Alert.alert("Scan music", e instanceof Error ? e.message : "Unable to complete this action.");
const formatSize = (bytes: number) => bytes >= 1024 * 1024
  ? (bytes / (1024 * 1024)).toFixed(1) + " MB"
  : Math.max(1, Math.round(bytes / 1024)) + " KB";

function IconAction({ icon, label, onPress, disabled = false, destructive = false }: {
  icon: IconName; label: string; onPress: () => void; disabled?: boolean; destructive?: boolean;
}) {
  const { colors } = useAppTheme();
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={[styles.iconAction, { opacity: disabled ? 0.32 : 1 }]}>
    <Ionicons name={icon} size={21} color={destructive ? colors.danger : colors.accent} />
  </TouchableOpacity>;
}

function Capture({ onPhoto, onDone, enabled, count, onBusy }: {
  onPhoto: (uri: string) => Promise<void>; onDone: () => void; enabled: boolean; count: number; onBusy: (busy: boolean) => void;
}) {
  const device = useCameraDevice("back");
  const permission = useCameraPermission();
  const photoOutput = usePhotoOutput({ containerFormat: "jpeg", quality: 0.9, qualityPrioritization: "quality" });
  const [active, setActive] = useState(AppState.currentState === "active");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    const s = AppState.addEventListener("change", state => { setActive(state === "active"); if (state !== "active") setReady(false); });
    return () => s.remove();
  }, []);
  async function capture() {
    if (lock.current || !enabled || !active || !ready) return;
    lock.current = true; setBusy(true); onBusy(true);
    try {
      const photo = await photoOutput.capturePhotoToFile({ flashMode: "off" }, {});
      const uri = photo.filePath.startsWith("file://") ? photo.filePath : "file://" + photo.filePath;
      try { await onPhoto(uri); } catch (e) { await removeTemp(uri); throw e; }
    } catch (e) { report(e); }
    finally { lock.current = false; setBusy(false); onBusy(false); }
  }
  return <View style={styles.capture}>
    {permission.hasPermission && device ? <View style={{ flex: 1 }}>
      <Camera style={StyleSheet.absoluteFill} device={device} isActive={active} outputs={[photoOutput]}
        onStarted={() => setReady(true)} onStopped={() => setReady(false)} onError={report} />
      <View pointerEvents="none" style={styles.frame} />
    </View> : <View style={styles.cameraMessage}>
      <Ionicons name="camera-outline" size={46} color="white" />
      <Text style={styles.cameraText}>{!permission.hasPermission ? "Allow camera access to photograph music. If previously denied, enable Camera in Android settings." : "Rear camera unavailable."}</Text>
      {permission.canRequestPermission && <TouchableOpacity onPress={() => void permission.requestPermission().catch(report)}>
        <Text style={{ color: "#8acbff", textAlign: "center", padding: 12 }}>Allow camera</Text>
      </TouchableOpacity>}
    </View>}
    <Text style={[styles.cameraText, { paddingTop: 14 }]}>{enabled ? "Keep the entire page flat and visible." : "Import limit reached. Review your pages."}</Text>
    <View style={styles.captureControls}>
      <View style={{ flex: 1, alignItems: "center" }}><Text style={{ color: "white", fontWeight: "600" }}>{count}</Text><Text style={{ color: "#c8c8c8", fontSize: 12 }}>Pages</Text></View>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Capture page"
        disabled={busy || !enabled || !device || !permission.hasPermission || !active || !ready} onPress={() => void capture()}
        style={[styles.shutter, { opacity: busy || !enabled || !ready ? 0.5 : 1 }]}>
        {busy ? <ActivityIndicator color="#111" /> : <View style={styles.shutterInner} />}
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={onDone} style={{ flex: 1, alignItems: "center", gap: 5 }}>
        <Ionicons name="checkmark-circle-outline" size={25} color="white" />
        <Text style={{ color: "white", fontSize: 13 }}>Review</Text>
      </TouchableOpacity>
    </View>
  </View>;
}

function PagePreview({ page, index, count, onClose, onRotate, onMove, onFilter, onApplyAll }: {
  page: ReviewPage; index: number; count: number; onClose: () => void; onRotate: () => void; onMove: (delta: number) => void; onFilter: (filter: ScanFilter, intensity: number) => void; onApplyAll: () => void;
}) {
  const { colors } = useAppTheme();
  const [zoom, setZoom] = useState(1);
  const [before, setBefore] = useState(false);
  const filter = page.filter ?? "original";
  const intensity = page.intensity ?? 1;
  const [viewport, setViewport] = useState({ width: 1, height: 1 });
  const landscape = page.rotation % 180 !== 0;
  const w = viewport.width * zoom, h = viewport.height * zoom;
  useEffect(() => { setZoom(1); setBefore(false); }, [page.id]);
  return <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}>
    <View style={styles.header}>
      <IconAction icon="chevron-back" label="Close page preview" onPress={onClose} />
      <Text style={[styles.headerTitle, { color: colors.text }]}>Page {index + 1} of {count}</Text>
      <IconAction icon="refresh-outline" label="Rotate clockwise" onPress={onRotate} />
    </View>
    <View style={{ flex: 1, backgroundColor: colors.surfaceSecondary }} onLayout={e => setViewport(e.nativeEvent.layout)}>
      <ScrollView horizontal contentContainerStyle={{ minWidth: viewport.width }} showsHorizontalScrollIndicator={zoom > 1}>
        <ScrollView style={{ width: w }} contentContainerStyle={{ minHeight: viewport.height }} showsVerticalScrollIndicator={zoom > 1}>
          <View style={{ width: w, height: h, alignItems: "center", justifyContent: "center" }}>
            <View style={{ width: landscape ? h : w, height: landscape ? w : h, transform: [{ rotate: page.rotation + "deg" }] }}>
              {filter !== "original" && intensity > 0 && !before
                ? <FilteredPageImage uri={page.uri} width={landscape?h:w} height={landscape?w:h} matrix={scanFilterMatrix(filter,intensity)} scan />
                : <Image source={{ uri: page.uri }} resizeMode="contain" style={{ width:"100%",height:"100%" }}/>}
            </View>
          </View>
        </ScrollView>
      </ScrollView>
    </View>
    <View style={{paddingHorizontal:12,paddingVertical:8,gap:8,borderTopWidth:StyleSheet.hairlineWidth,borderColor:colors.separator}}>
      <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>
        <Text style={{color:colors.text,fontWeight:"600"}}>Filters</Text>
        <TouchableOpacity disabled={filter==="original"} onPress={()=>setBefore(v=>!v)}>
          <Text style={{color:filter==="original"?colors.tertiaryText:colors.accent,padding:6}}>{before?"Show filtered":"Show original"}</Text>
        </TouchableOpacity>
      </View>
      <View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>
        {scanFilters.map(option=><TouchableOpacity key={option.value} accessibilityRole="radio" accessibilityState={{checked:filter===option.value}} onPress={()=>{setBefore(false);onFilter(option.value,intensity);}}
          style={{flexGrow:1,alignItems:"center",padding:10,borderWidth:1,borderRadius:10,borderColor:filter===option.value?colors.accent:colors.border,backgroundColor:filter===option.value?colors.selectedBackground:colors.surface}}>
          <Text style={{color:filter===option.value?colors.accent:colors.text,fontSize:13,fontWeight:"600"}}>{option.label}</Text>
        </TouchableOpacity>)}
      </View>
      {filter!=="original" && <View style={{flexDirection:"row",alignItems:"center",gap:8}}>
        <Text style={{color:colors.secondaryText}}>Strength</Text>
        <Slider style={{flex:1,height:38}} minimumValue={0} maximumValue={1} step={0.05} value={intensity} minimumTrackTintColor={colors.accent} thumbTintColor={colors.accent} onValueChange={v=>{setBefore(false);onFilter(filter,v);}} accessibilityLabel="Filter strength"/>
        <Text style={{color:colors.text,width:42,textAlign:"right"}}>{Math.round(intensity*100)}%</Text>
      </View>}
      {count>1 && <TouchableOpacity onPress={onApplyAll} style={{alignSelf:"flex-end",padding:6}}><Text style={{color:colors.accent,fontWeight:"600"}}>Apply to all pages</Text></TouchableOpacity>}
    </View>
    <View style={[styles.previewControls, { borderColor: colors.separator }]}>
      <IconAction icon="chevron-back" label="Previous page" disabled={index === 0} onPress={() => onMove(-1)} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <IconAction icon="remove-circle-outline" label="Zoom out" disabled={zoom <= 1} onPress={() => setZoom(z => Math.max(1, z - 0.5))} />
        <TouchableOpacity accessibilityLabel="Reset zoom" onPress={() => setZoom(1)}><Text style={{ color: colors.text, fontVariant: ["tabular-nums"], padding: 8 }}>{Math.round(zoom * 100)}%</Text></TouchableOpacity>
        <IconAction icon="add-circle-outline" label="Zoom in" disabled={zoom >= 3} onPress={() => setZoom(z => Math.min(3, z + 0.5))} />
      </View>
      <IconAction icon="chevron-forward" label="Next page" disabled={index >= count - 1} onPress={() => onMove(1)} />
    </View>
  </View>;
}

export default function ScanScoreModal({ initialMode, onClose, onComplete }: Props) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const columns = width < 352 ? 1 : Math.max(2, Math.min(5, Math.floor((width - 32 + 12) / 196)));
  const cardWidth = (width - 32 - (columns - 1) * 12) / columns;
  const [camera, setCamera] = useState(initialMode === "camera" && !isDocumentScannerAvailable);
  const [scannerOpening, setScannerOpening] = useState(initialMode === "camera" && isDocumentScannerAvailable);
  const [scannerError, setScannerError] = useState("");
  const scanning = useRef(false);
  const mounted = useRef(true);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [pages, setPages] = useState<ReviewPage[]>([]);
  const pagesRef = useRef<ReviewPage[]>([]);
  const owned = useRef(new Set<string>());
  const sequence = useRef(0);
  const pickerShown = useRef(false);
  const [startingPicker, setStartingPicker] = useState(initialMode === "photos");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState("");
  const lock = useRef(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const previewIndex = pages.findIndex(p => p.id === previewId);
  const totalBytes = pages.reduce((n, p) => n + p.size, 0);
  const limitReached = pages.length >= MAX_SCAN_PAGES || totalBytes >= MAX_SCAN_BYTES;
  const update = (next: ReviewPage[]) => { pagesRef.current = next; setPages(next); };
  const makePage = async (uri: string): Promise<ReviewPage> => ({ ...await inspectScanPage(uri), id: String(++sequence.current) });
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; for (const uri of owned.current) void removeTemp(uri); };
  }, []);
  const scan = async (initial = false) => {
    if (lock.current) return;
    if (!isDocumentScannerAvailable) { setCamera(true); return; }
    const current = pagesRef.current;
    const remainingPages = MAX_SCAN_PAGES - current.length;
    const remainingBytes = MAX_SCAN_BYTES - current.reduce((n,p)=>n+p.size,0);
    if (remainingPages <= 0 || remainingBytes <= 0) return;
    lock.current = true; scanning.current = true;
    setScannerOpening(true); setScannerError(""); setBusy("Opening document scanner…");
    let cancelSession = false;
    const newOwned: string[] = [];
    try {
      const uris = await scanDocuments(remainingPages, remainingBytes);
      if (!uris?.length) {
        cancelSession = initial && pagesRef.current.length === 0;
      } else if (!mounted.current) {
        await Promise.all(uris.map(removeTemp));
      } else {
        for (const uri of uris) { owned.current.add(uri); newOwned.push(uri); }
        setBusy("Preparing scanned pages…");
        const candidates = await Promise.all(uris.map(makePage));
        if (!mounted.current) return;
        const next = [...pagesRef.current, ...candidates];
        validateScanBatch(next); update(next);
      }
    } catch (e) {
      for (const uri of newOwned) { owned.current.delete(uri); void removeTemp(uri); }
      if (mounted.current) setScannerError(e instanceof Error ? e.message : "Unable to open or import from document scanner.");
    } finally {
      lock.current = false; scanning.current = false;
      if (mounted.current) {
        setBusy(""); setScannerOpening(false);
        if (cancelSession) onClose();
      }
    }
  };
  const capture = async (uri: string) => {
    owned.current.add(uri);
    try {
      const next = [...pagesRef.current, await makePage(uri)];
      validateScanBatch(next); update(next);
    } catch (e) { owned.current.delete(uri); throw e; }
  };
  const choose = async (initial = false) => {
    if (lock.current) return;
    lock.current = true; setBusy("Selecting photos…");
    const newOwned: string[] = [];
    let cancelSession = false;
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: ["image/jpeg", "image/png"], multiple: true, copyToCacheDirectory: true });
      if (result.canceled) {
        cancelSession = initial && pagesRef.current.length === 0;
      } else {
        for (const asset of result.assets) {
          if (FS.cacheDirectory && asset.uri.startsWith(FS.cacheDirectory) && !owned.current.has(asset.uri)) {
            owned.current.add(asset.uri); newOwned.push(asset.uri);
          }
        }
        const candidates = await Promise.all(result.assets.map(asset => makePage(asset.uri)));
        const next = [...pagesRef.current, ...candidates];
        validateScanBatch(next); update(next);
      }
    } catch (e) {
      for (const uri of newOwned) { owned.current.delete(uri); void removeTemp(uri); }
      report(e);
    } finally {
      lock.current = false; setBusy("");
      if (cancelSession) onClose();
      else if (initial) setStartingPicker(false);
    }
  };
  const move = (i: number, delta: number) => {
    const next = [...pagesRef.current];
    if (i + delta < 0 || i + delta >= next.length) return;
    [next[i], next[i + delta]] = [next[i + delta], next[i]]; update(next);
  };
  const rotate = (id: string) => update(pagesRef.current.map(p => p.id === id ? { ...p, rotation: (p.rotation + 90) % 360 } : p));
  const remove = (page: ReviewPage) => {
    const next = pagesRef.current.filter(p => p.id !== page.id); update(next);
    if (!next.some(p => p.uri === page.uri) && owned.current.delete(page.uri)) void removeTemp(page.uri);
  };
  const close = () => {
    if (previewId) { setPreviewId(null); return; }
    if (scanning.current) {
      void cancelDocumentScannerOpening().catch(report);
      return;
    }
    if (cameraBusy || lock.current) return;
    if (!pages.length) { onClose(); return; }
    Alert.alert("Discard scan?", "Unsaved pages will be removed.", [{ text: "Keep editing", style: "cancel" }, { text: "Discard", style: "destructive", onPress: onClose }]);
  };
  const save = async () => {
    if (lock.current || !pages.length) return;
    lock.current = true; setBusy("Preparing score…");
    try { const result = await createScannedScore(pagesRef.current, title, setBusy); onComplete(result); }
    catch (e) { report(e); }
    finally { lock.current = false; setBusy(""); }
  };
  const addAction = (label: string, icon: IconName, fn: () => void) => <TouchableOpacity
    accessibilityRole="button" disabled={!!busy || limitReached} onPress={fn}
    style={[styles.addAction, { backgroundColor: colors.surface, borderColor: colors.border, opacity: busy || limitReached ? 0.45 : 1 }]}>
    <Ionicons name={icon} size={22} color={colors.accent} />
    <Text style={{ color: colors.text, fontWeight: "600", fontSize: 15 }}>{label}</Text>
  </TouchableOpacity>;
  const header = <View style={{ gap: 16, paddingBottom: 18 }}>
    <View style={{ gap: 6 }}>
      <Text style={{ color: colors.secondaryText, fontSize: 13, fontWeight: "600" }}>Score title</Text>
      <TextInput accessibilityLabel="Score title" editable={!busy} value={title} onChangeText={setTitle}
        placeholder="Scanned score" placeholderTextColor={colors.tertiaryText}
        style={[styles.input, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]} />
    </View>
    <View style={{ flexDirection: "row", gap: 10 }}>
      {addAction(isDocumentScannerAvailable ? "Scan pages" : "Take photos", "scan-outline", () => void scan())}
      {addAction("Import photos", "images-outline", () => void choose())}
    </View>
    {isDocumentScannerAvailable && <View style={{gap:6}}>
      {!!scannerError && <Text accessibilityRole="alert" style={{color:colors.warning}}>{scannerError}</Text>}
      <TouchableOpacity accessibilityRole="button" disabled={!!busy || limitReached} onPress={()=>{setScannerError("");setCamera(true);}} style={{alignSelf:"flex-start",paddingVertical:8,flexDirection:"row",gap:6,alignItems:"center"}}>
        <Ionicons name="camera-outline" size={18} color={colors.accent}/>
        <Text style={{color:colors.accent}}>Use basic camera instead</Text>
      </TouchableOpacity>
    </View>}
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <Text style={{ color: colors.text, fontSize: 18, fontWeight: "600" }}>Pages <Text style={{ color: colors.secondaryText, fontSize: 15, fontWeight: "400" }}>({pages.length})</Text></Text>
      {!!pages.length && <Text style={{ color: colors.secondaryText, fontSize: 13 }}>{formatSize(totalBytes)}</Text>}
    </View>
    {!!pages.length && <Text style={{color:colors.secondaryText,fontSize:13}}>Tap a page to preview, rotate or apply filters.</Text>}
    {limitReached && <Text style={{ color: colors.warning }}>Import limit reached. Create the PDF or remove pages to add more.</Text>}
    {!pages.length && <View style={[styles.empty, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      <Ionicons name="document-outline" size={38} color={colors.tertiaryText}/>
      <Text style={{color: colors.text, fontSize: 16, fontWeight:"600"}}>No pages yet</Text>
      <Text style={{color: colors.secondaryText, textAlign:"center"}}>Photograph a score or import images to get started.</Text>
    </View>}
  </View>;
  return <Modal visible animationType="slide" onShow={() => {
    if (pickerShown.current) return;
    pickerShown.current = true;
    if (initialMode === "photos") void choose(true);
    else if (isDocumentScannerAvailable) void scan(true);
  }} onRequestClose={close}>
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={[styles.header, { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.separator }]}>
        <IconAction icon="close" label="Close scanner" disabled={(!!busy && !scannerOpening) || cameraBusy} onPress={close} />
        <Text style={[styles.headerTitle, { color: colors.text }]}>Scan music</Text>
        {!!pages.length && <Text style={{ color: colors.secondaryText, fontSize: 13, paddingRight: 14 }}>{pages.length} {pages.length === 1 ? "page" : "pages"}</Text>}
      </View>
      {scannerOpening ? <View style={{ flex:1,justifyContent:"center",alignItems:"center",gap:12,padding:24 }}>
        <ActivityIndicator color={colors.accent}/>
        <Text style={{color:colors.text,fontWeight:"600"}}>{busy || "Opening document scanner…"}</Text>
        <Text style={{color:colors.secondaryText,textAlign:"center"}}>{Platform.OS === "android" ? "The first scan may take a little longer while Google Play services prepares the scanner." : "Opening the document camera. Allow camera access if requested."}</Text>
      </View> : startingPicker ? <View style={{ flex: 1, justifyContent: "center", alignItems: "center", gap: 12 }}><ActivityIndicator color={colors.accent} /><Text style={{ color: colors.secondaryText }}>Opening photo picker…</Text></View> : camera ? <Capture onPhoto={capture} onDone={() => setCamera(false)} enabled={!limitReached} count={pages.length} onBusy={setCameraBusy}/> : <>
        <FlatList key={columns} data={pages} numColumns={columns} keyExtractor={p => p.id}
          keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 24 }}
          columnWrapperStyle={columns > 1 ? { gap: 12 } : undefined}
          ListHeaderComponent={header}
          initialNumToRender={Math.max(6, columns * 2)} maxToRenderPerBatch={columns * 2} windowSize={5}
          renderItem={({ item: page, index }) => {
            const photoWidth = cardWidth - 18, photoHeight = photoWidth * 1.28;
            const rotated = page.rotation % 180 !== 0;
            return <View style={[styles.card, { width: cardWidth, backgroundColor: colors.surface, borderColor: colors.border }]}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={"Preview page " + (index + 1)} disabled={!!busy} onPress={() => setPreviewId(page.id)}
                style={[styles.thumbnail, { width: photoWidth, height: photoHeight }]}>
                <Image source={{ uri: page.uri }} resizeMode="contain" resizeMethod="resize"
                  style={{ width: rotated ? photoHeight : photoWidth, height: rotated ? photoWidth : photoHeight, transform: [{ rotate: page.rotation + "deg" }] }} />
              </TouchableOpacity>
              <Text style={{ color: colors.text, fontWeight: "600", paddingTop: 9, textAlign: "center" }}>Page {index + 1}</Text>
              {page.filter && page.filter!=="original" && <Text style={{color:colors.accent,textAlign:"center",fontSize:12}}>{scanFilters.find(f=>f.value===page.filter)?.label}</Text>}
              <View style={styles.cardActions}>
                <IconAction icon="chevron-back-outline" label={"Move page " + (index + 1) + " earlier"} disabled={!!busy || index === 0} onPress={() => move(index, -1)} />
                <IconAction icon="chevron-forward-outline" label={"Move page " + (index + 1) + " later"} disabled={!!busy || index === pages.length - 1} onPress={() => move(index, 1)} />
                <IconAction icon="refresh-outline" label={"Rotate page " + (index + 1)} disabled={!!busy} onPress={() => rotate(page.id)} />
                <IconAction icon="trash-outline" label={"Remove page " + (index + 1)} destructive disabled={!!busy} onPress={() => remove(page)} />
              </View>
            </View>;
          }} />
        <View style={[styles.footer, { borderColor: colors.separator, backgroundColor: colors.background }]}>
          {!!busy && <View style={styles.progress}><ActivityIndicator color={colors.accent}/><Text style={{ color: colors.text, flex: 1 }}>{busy}</Text></View>}
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Create PDF" disabled={!!busy || !pages.length} onPress={() => void save()}
            style={[styles.primary, { backgroundColor: colors.accent, opacity: busy || !pages.length ? 0.45 : 1 }]}>
            <Ionicons name="document-text-outline" size={21} color={colors.onAccent} />
            <Text style={{ color: colors.onAccent, fontSize: 16, fontWeight: "600" }}>Create PDF</Text>
          </TouchableOpacity>
        </View>
      </>}
      {previewIndex >= 0 && <PagePreview page={pages[previewIndex]} index={previewIndex} count={pages.length}
        onClose={() => setPreviewId(null)} onRotate={() => rotate(pages[previewIndex].id)}
        onMove={delta => setPreviewId(pages[previewIndex + delta]?.id ?? previewId)}
        onFilter={(filter,intensity)=>update(pagesRef.current.map(p=>p.id===previewId?{...p,filter,intensity}:p))}
        onApplyAll={()=>{const current=pagesRef.current.find(p=>p.id===previewId);if(current)update(pagesRef.current.map(p=>({...p,filter:current.filter,intensity:current.intensity})));}}/>}
    </SafeAreaView>
  </Modal>;
}
const styles = StyleSheet.create({
  header: { minHeight: 56, flexDirection: "row", alignItems: "center", paddingHorizontal: 8 },
  headerTitle: { flex: 1, marginLeft: 4, fontSize: 24, fontWeight: "600" },
  iconAction: { flexGrow: 1, minWidth: 32, maxWidth: 46, height: 44, justifyContent: "center", alignItems: "center" },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, paddingHorizontal: 13, paddingVertical: 12, fontSize: 16 },
  addAction: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, paddingHorizontal: 10, minHeight: 52, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12 },
  empty: { padding: 24, alignItems: "center", gap: 10, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  card: { marginBottom: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 8 },
  thumbnail: { backgroundColor: "#fff", alignItems: "center", justifyContent: "center", overflow: "hidden", borderRadius: 5 },
  cardActions: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 3 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, padding: 16, gap: 10 },
  progress: { flexDirection: "row", gap: 10, alignItems: "center" },
  primary: { minHeight: 50, borderRadius: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  previewControls: { minHeight: 60, paddingHorizontal: 12, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  capture: { flex: 1, backgroundColor: "#111" },
  frame: { position: "absolute", top: "8%", bottom: "8%", left: "8%", right: "8%", borderWidth: 2, borderColor: "#fff", borderRadius: 12 },
  cameraMessage: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24, gap: 12 },
  cameraText: { color: "white", textAlign: "center", paddingHorizontal: 16 },
  captureControls: { flexDirection: "row", justifyContent: "space-around", alignItems: "center", padding: 16 },
  shutter: { width: 74, height: 74, borderRadius: 37, borderWidth: 3, borderColor: "white", justifyContent: "center", alignItems: "center" },
  shutterInner: { width: 60, height: 60, borderRadius: 30, backgroundColor: "white" },
});
