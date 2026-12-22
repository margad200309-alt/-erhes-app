// Апп нээгдэхэд гарах эхлэх дэлгэц: лого бичлэг + доод хэсэгт "Developed by EM Software"
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Image, Modal, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { Text } from './Text';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVideoPlayer, VideoView } from 'expo-video';

const VIDEO = require('../../assets/intro/intro.mp4');
const POSTER = require('../../assets/intro/poster.jpg');
const MAX_MS = 6500; // бичлэг ачаалагдахгүй бол ч гэсэн 6.5 секундын дараа хаагдана

export default function Intro({ onDone }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const size = Math.min(width * 0.78, height * 0.5, 420);
  const fade = useRef(new Animated.Value(1)).current;
  const credit = useRef(new Animated.Value(0)).current;
  const [ready, setReady] = useState(false);
  const closing = useRef(false);

  const player = useVideoPlayer(VIDEO, (p) => { p.loop = false; p.muted = true; p.play(); });

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    Animated.timing(fade, { toValue: 0, duration: 380, useNativeDriver: true }).start(() => onDone());
  };

  useEffect(() => {
    // "Developed by EM Software" доороос гарч ирнэ
    Animated.timing(credit, { toValue: 1, duration: 700, delay: 500, useNativeDriver: true }).start();
    const s1 = player.addListener('statusChange', ({ status }) => { if (status === 'readyToPlay') { setReady(true); player.play(); } if (status === 'error') close(); });
    const s2 = player.addListener('playToEnd', () => setTimeout(close, 350));
    const t = setTimeout(close, MAX_MS);
    // "Хөдөлгөөн багасгах" асаалттай бол бичлэг тоглуулахгүй, лого 1.2 секунд харуулаад хаана
    let t2;
    AccessibilityInfo.isReduceMotionEnabled().then((r) => { if (r) { player.pause(); t2 = setTimeout(close, 1200); } }).catch(() => {});
    return () => { s1.remove(); s2.remove(); clearTimeout(t); clearTimeout(t2); };
  }, [player]);

  return (
    // Modal: апп-ын бүх дэлгэцийн (native) дээр бүтэн дэлгэцээр гарна; бичлэг дуусахад апп нээгдэнэ
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
    <Animated.View style={[st.wrap, { opacity: fade }]}>
      <StatusBar style="dark" />
      <Pressable style={st.center} onPress={close} accessibilityRole="button" accessibilityLabel="Эрхэс зочид буудал. Алгасах бол дарна уу">
        <Image source={POSTER} style={{ width: size, height: size, position: 'absolute' }} />
        <VideoView
          player={player}
          style={{ width: size, height: size, opacity: ready ? 1 : 0 }}
          contentFit="contain"
          nativeControls={false}
          allowsFullscreen={false}
          allowsPictureInPicture={false}
        />
      </Pressable>
      <Animated.View
        pointerEvents="none"
        style={[st.credit, { bottom: insets.bottom + 28, opacity: credit,
          transform: [{ translateY: credit.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}
      >
        <Text style={st.by}>Developed by</Text>
        <Text style={st.em}>EM Software</Text>
      </Animated.View>
    </Animated.View>
    </Modal>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#fff' },
  center: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center' },
  credit: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: 2 },
  by: { fontSize: 12, color: '#8a93a6', letterSpacing: 1.5, textTransform: 'uppercase' },
  em: { fontSize: 16, fontWeight: '800', color: '#1b2a4a', letterSpacing: 0.5 },
});
