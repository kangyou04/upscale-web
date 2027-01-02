(() => {
  // Pure zero-dependency 3D Cinema Camera Simulator (Canvas 2D real perspective projection + shading)
  // Demonstrates exact 3D camera moves, FOV (true Vertigo dolly zoom), elevation, lighting, and dual-view locator.

  const MOVES = [
    {
      id: "dolly-push-in", label: "돌리 인 (전진)", en: "Slow Dolly Push-In", group: "전진·후진",
      viewpoint: "눈높이 정면 · 피사체(얼굴)로 직선 전진",
      prompt: "slow dolly push-in. Movement: glide smoothly forward toward the subject at eye level. Speed: gradual and steady. Framing: tighten naturally from medium shot to close-up with subtle parallax. End: settle cleanly on a tighter composition."
    },
    {
      id: "dolly-pull-back", label: "돌리 아웃 (후진)", en: "Dolly Pull-Back Reveal", group: "전진·후진",
      viewpoint: "눈높이 정면 · 피사체에서 뒤로 물러나며 공간 공개",
      prompt: "dolly pull-back reveal. Movement: retreat smoothly backward away from the subject at eye level. Speed: calm and even. Framing: expand from tight framing into a wider view revealing the surrounding space. End: hold on a balanced wide composition."
    },
    {
      id: "rear-follow", label: "리어 팔로우 (등 뒤 추격)", en: "Rear Follow Tracking", group: "전진·후진",
      viewpoint: "등 뒤 눈높이 · 피사체 뒤를 일정 거리로 따라 전진",
      prompt: "rear follow tracking shot. Movement: track smoothly forward directly behind the subject at matching walking pace. Speed: steady natural rhythm. Framing: keep subject shoulders centered as the space opens ahead. End: maintain forward momentum."
    },
    {
      id: "front-lead", label: "프론트 리드 (앞에서 뒤로)", en: "Front Lead Reverse Track", group: "전진·후진",
      viewpoint: "정면 눈높이 · 전진하는 피사체 앞에서 뒤로 걸으며 마주 촬영",
      prompt: "front lead tracking shot. Movement: dolly smoothly backward in front of the advancing subject to preserve constant distance. Speed: matched confident walking tempo. Framing: steady eye-level medium shot capturing front presence. End: hold crisp front momentum."
    },
    {
      id: "low-chase", label: "로우앵글 고속 체이스", en: "Low-Angle Dynamic Chase", group: "전진·후진",
      viewpoint: "바닥 35cm 극로우 · 지면 가까이서 고속 전진 추격",
      prompt: "low-angle dynamic chase shot. Movement: track forward rapidly close to ground level pursuing the moving subject. Speed: energetic high-speed glide. Framing: keep horizon low so the subject towers dynamically with dramatic perspective. End: sustain relentless velocity."
    },
    {
      id: "creep-in", label: "초저속 스텔스 크립 인", en: "Ultra-Slow Tension Creep-In", group: "전진·후진",
      viewpoint: "정면 눈높이 · 알아채기 힘들 만큼 아주 느리게 압박 전진",
      prompt: "imperceptible slow creep-in. Movement: advance almost invisibly forward toward the subject along a razor-steady track. Speed: ultra-slow creeping pace building quiet psychological dread. Framing: gradually tighten onto the subject's eyes. End: linger in tense closeness."
    },
    {
      id: "slow-zoom-in", label: "줌 인 (광학 확대)", en: "Slow Optical Zoom In", group: "줌·렌즈",
      viewpoint: "정면 위치 고정 · 렌즈 화각만 35mm→95mm 확대",
      prompt: "slow optical zoom in. Movement: slowly increase lens focal length from a locked camera position toward a tighter frame. Speed: gradual and even. Framing: keep the main subject centered and readable as it grows larger. End: finish on a stable tighter composition."
    },
    {
      id: "slow-zoom-out", label: "줌 아웃 (광학 축소)", en: "Slow Optical Zoom Out", group: "줌·렌즈",
      viewpoint: "정면 위치 고정 · 클로즈업에서 95mm→28mm 화각 축소",
      prompt: "slow optical zoom out. Movement: smoothly widen lens focal length from a locked camera position revealing the wider environment. Speed: calm and even. Framing: pull smoothly back from tight focus into an expansive frame. End: settle on a balanced wide view."
    },
    {
      id: "crash-zoom", label: "크래시 줌 인 (급확대)", en: "Crash Zoom In", group: "줌·렌즈",
      viewpoint: "정면 고정 · 0.4초 만에 초고속 광학 줌인",
      prompt: "crash zoom in. Movement: stationary camera executing an instant rapid optical zoom onto the subject. Speed: explosive snap. Framing: jump sharply from wide shot to tight close-up. End: stop dead on a crisp frame."
    },
    {
      id: "crash-zoom-out", label: "크래시 줌 아웃 (급축소)", en: "Crash Zoom Out", group: "줌·렌즈",
      viewpoint: "정면 고정 · 클로즈업에서 0.3초 만에 와이드로 급축소",
      prompt: "crash zoom out. Movement: stationary camera snapping rapidly outward from extreme close-up to wide shot. Speed: sudden punchy snap-back. Framing: shockingly reveal the chaotic surroundings in an instant. End: lock sharply on the wide frame."
    },
    {
      id: "dolly-zoom", label: "돌리 줌 (버티고)", en: "Dolly Zoom (Vertigo Effect)", group: "줌·렌즈",
      viewpoint: "정면 · 카메라 후진(←) + 렌즈 줌인(→) 동시 = 배경 압축",
      prompt: "dolly zoom (vertigo effect). Movement: physically dolly backward while simultaneously zooming the lens inward. Speed: deliberate controlled pace. Framing: keep the subject scale constant while the background warps and compresses dramatically. End: hold briefly at peak tension."
    },
    {
      id: "rack-focus", label: "랙 포커스 (초점 전환)", en: "Shallow DOF Rack Focus", group: "줌·렌즈",
      viewpoint: "카메라 고정 · 전경 오브제에서 중앙 피사체로 초점 이동",
      prompt: "cinematic rack focus pull. Movement: locked camera with f/1.4 shallow depth of field shifting focus smoothly from blurred foreground element to razor-sharp main subject. Speed: measured 2-second focus pull. Framing: hold stable balanced composition. End: lock sharp focus on the subject."
    },
    {
      id: "telephoto-compress", label: "200mm 망원 배경 압축", en: "200mm Telephoto Compression", group: "줌·렌즈",
      viewpoint: "원거리 200mm 초망원 · 멀리 배경 기둥이 바로 뒤에 밀착",
      prompt: "200mm telephoto compression shot. Movement: subtle stabilized float from far away using a long telephoto lens. Speed: calm restrained drift. Framing: dramatically flatten depth so distant background structures loom massive right behind the sharp subject. End: maintain creamy compressed bokeh."
    },
    {
      id: "orbit-360", label: "오빗 360° (회전)", en: "360° Orbit Shot", group: "회전·트래킹",
      viewpoint: "눈높이 수평 · 피사체 둘레를 360° 원형 선회",
      prompt: "360-degree orbit shot. Movement: circle smoothly 360 degrees horizontally around the subject at eye level. Speed: slow and steady without sudden acceleration. Framing: keep the subject anchored in center while the background rotates smoothly. End: complete a clean continuous orbit."
    },
    {
      id: "arc-180", label: "180° 반원 아크", en: "180° Front Arc Shot", group: "회전·트래킹",
      viewpoint: "눈높이 수평 · 피사체 앞쪽 반원 180° 선회",
      prompt: "180-degree front arc shot. Movement: glide along a smooth semi-circular path across the front of the subject at eye level. Speed: calm even arc. Framing: keep subject centered while shifting background perspective. End: settle cleanly on the opposite three-quarter angle."
    },
    {
      id: "low-orbit", label: "로우앵글 영웅 오빗", en: "Low-Angle Heroic Orbit", group: "회전·트래킹",
      viewpoint: "무릎 아래 로우앵글 · 올려다보며 피사체 둘레 선회",
      prompt: "low-angle heroic orbit shot. Movement: circle smoothly around the subject from knee-level angled slightly upward. Speed: majestic deliberate arc. Framing: elevate the subject with monumental heroic presence against upper backdrop. End: land on a powerful front three-quarter pose."
    },
    {
      id: "high-orbit", label: "하이앵글 부감 오빗", en: "Elevated High-Angle Orbit", group: "회전·트래킹",
      viewpoint: "위쪽 40° 부감 · 비스듬히 내려다보며 피사체 주위 선회",
      prompt: "elevated high-angle orbit shot. Movement: orbit smoothly around the subject from a 40-degree downward vantage. Speed: tranquil steady arc. Framing: reveal both subject and surrounding floor layout simultaneously. End: settle cleanly on the elevated diagonal view."
    },
    {
      id: "spiral-rise-orbit", label: "나선 상승 오빗 (스파이럴)", en: "Spiral Rising Orbit", group: "회전·트래킹",
      viewpoint: "눈높이 → 상공 · 360° 회전하면서 동시에 나선형으로 수직 상승",
      prompt: "spiral rising orbit shot. Movement: circle smoothly around the subject while simultaneously ascending upward in a continuous corkscrew spiral. Speed: fluid poetic lift. Framing: transition from intimate orbit to soaring high-angle vista. End: hover majestically above."
    },
    {
      id: "side-track", label: "사이드 트래킹", en: "Lateral Tracking Slider", group: "회전·트래킹",
      viewpoint: "정면·옆면 눈높이 · 레일 타고 좌→우 수평 평행 이동",
      prompt: "lateral tracking shot. Movement: translate the camera smoothly sideways along a straight horizontal track parallel to the subject. Speed: steady controlled glide. Framing: preserve level horizon with layered foreground and background parallax. End: glide smoothly to rest."
    },
    {
      id: "foreground-parallax", label: "전경 시차 슬라이더", en: "Foreground Parallax Reveal", group: "회전·트래킹",
      viewpoint: "옆면 슬라이더 · 흐린 전경 기둥 뒤에서 미끄러지며 피사체 공개",
      prompt: "foreground parallax reveal. Movement: glide laterally behind close out-of-focus foreground pillars to reveal the subject cleanly. Speed: silky slow slider movement. Framing: emphasize rich three-layer depth separating foreground, subject, and backdrop. End: settle unobstructed on the subject."
    },
    {
      id: "crane-up", label: "크레인 상승", en: "Crane Up Reveal", group: "높이·항공",
      viewpoint: "정면 눈높이 → 하늘로 수직 상승하며 내려다봄",
      prompt: "crane up reveal. Movement: rise smoothly upward into the air while tilting slightly downward to hold the subject. Speed: constant stabilized ascent. Framing: expand from eye level into an elevated wide establishing perspective. End: settle briefly at the top."
    },
    {
      id: "crane-down", label: "크레인 하강", en: "Crane Down Landing", group: "높이·항공",
      viewpoint: "상공에서 시작 → 피사체 눈높이로 부드럽게 하강",
      prompt: "crane down landing. Movement: descend smoothly downward from an elevated height toward the subject. Speed: fluid measured drop. Framing: transition from high wide context into a steady eye-level frame. End: lock cleanly at eye height."
    },
    {
      id: "pedestal-up", label: "페데스탈 상승 (수평 유지)", en: "Pedestal Up (Level Lift)", group: "높이·항공",
      viewpoint: "렌즈 수평 고정 · 고개 안 숙이고 엘리베이터처럼 수직 상승",
      prompt: "pedestal up shot. Movement: elevate the entire camera straight vertically while keeping the lens strictly level without tilting. Speed: silky steady vertical lift. Framing: rise smoothly past lower foreground into eye-level or upper view. End: hold steady level horizon."
    },
    {
      id: "pedestal-down", label: "페데스탈 하강 (수평 유지)", en: "Pedestal Down (Level Drop)", group: "높이·항공",
      viewpoint: "렌즈 수평 고정 · 위에서 바닥 높이로 수평 유지 수직 하강",
      prompt: "pedestal down shot. Movement: lower the entire camera straight down while keeping the lens perfectly level without tilting. Speed: controlled smooth descent. Framing: transition cleanly from standing height to ground-level details. End: settle steadily near floor level."
    },
    {
      id: "jib-arc-up", label: "지브 암 곡선 상승", en: "Sweeping Jib Arm Lift", group: "높이·항공",
      viewpoint: "측면 로우 → 대각선 곡선 호를 그리며 상공으로 스윙 상승",
      prompt: "sweeping jib arm shot. Movement: swing upward and sideways along a smooth curved crane arm arc from low side to elevated wide angle. Speed: graceful cinematic sweep. Framing: dynamically open the space around the subject. End: pause gracefully at the peak arc."
    },
    {
      id: "birds-eye", label: "버즈아이 90° 탑다운", en: "Bird's-Eye 90° Top-Down", group: "높이·항공",
      viewpoint: "머리 바로 위 90° 수직 · 바닥으로 수직 내려다보며 회전",
      prompt: "90-degree bird's-eye top-down shot. Movement: position camera directly overhead pointing strictly 90 degrees straight down with slow clockwise rotation. Speed: tranquil measured drift. Framing: emphasize clean overhead geometric symmetry. End: hold steady vertical view."
    },
    {
      id: "gods-eye-ascent", label: "갓스아이 90° 무한 상승", en: "God's-Eye Vertical Ascent", group: "높이·항공",
      viewpoint: "머리 위 90° 수직 고정 · 그대로 하늘 높이 수직 상승",
      prompt: "god's-eye vertical ascent. Movement: pull straight vertically upward into the sky while keeping the lens locked strictly 90 degrees downward. Speed: smooth accelerating lift. Framing: watch the subject shrink gracefully into expansive geometric surroundings. End: hold high altitude view."
    },
    {
      id: "high-angle", label: "하이앵글 45° 부감", en: "45° High-Angle Shot", group: "높이·항공",
      viewpoint: "위쪽 45° 사선 · 비스듬히 피사체를 내려다봄",
      prompt: "45-degree high-angle shot. Movement: gently drift from an elevated vantage angled 45 degrees downward at the subject. Speed: subtle smooth motion. Framing: capture both subject and surrounding ground plane cleanly. End: hold steady diagonal perspective."
    },
    {
      id: "worms-eye", label: "웜즈아이 극로우 앙각", en: "Worm's-Eye Low Angle", group: "높이·항공",
      viewpoint: "바닥 아래 극로우 · 피사체를 위로 올려다봄 (영웅 샷)",
      prompt: "worm's-eye low-angle shot. Movement: position camera close to ground level angled upward toward the subject. Speed: slow subtle push or steady hold. Framing: exaggerate height and monumental presence against upper background. End: maintain bold upward angle."
    },
    {
      id: "pan-horiz", label: "수평 팬 (좌↔우)", en: "Slow Horizontal Pan", group: "팬·틸트",
      viewpoint: "제자리 삼각대 고정 · 렌즈만 좌↔우 수평 회전",
      prompt: "slow horizontal pan. Movement: pivot the camera smoothly horizontally from a fixed tripod position. Speed: calm constant pan. Framing: keep the horizon perfectly level across the sweep. End: settle cleanly on the final target."
    },
    {
      id: "pan-follow-pass", label: "패스바이 추적 팬", en: "Pass-By Tracking Pan", group: "팬·틸트",
      viewpoint: "제자리 고정 · 왼쪽에서 오른쪽으로 지나가는 대상을 따라 회전",
      prompt: "pass-by tracking pan. Movement: pivot smoothly from a stationary position following a fast-passing subject from left to right across the frame. Speed: fluid matched tracking swing. Framing: keep subject centered with natural horizontal background blur. End: follow cleanly into distance."
    },
    {
      id: "whip-pan", label: "휩 팬 (초고속 가로 전환)", en: "Whip Pan Snap", group: "팬·틸트",
      viewpoint: "제자리 고정 · 0.3초 초고속 가로 스윙 + 모션 블러",
      prompt: "whip pan. Movement: rotate the camera rapidly horizontally from one fixed point to a new target. Speed: fast snap with brief directional motion blur. Framing: depart cleanly from first composition and land sharply on the second. End: lock onto a crisp final frame."
    },
    {
      id: "tilt-up", label: "틸트 업 (발→머리)", en: "Slow Tilt Up", group: "팬·틸트",
      viewpoint: "제자리 고정 · 발끝에서 머리·하늘로 수직 올려다봄",
      prompt: "tilt up. Movement: rotate the camera smoothly upward from one fixed point. Speed: smooth constant vertical tilt. Framing: keep the vertical subject centered as the frame travels upward. End: land cleanly on the upper target."
    },
    {
      id: "tilt-down", label: "틸트 다운 (하늘→발)", en: "Slow Tilt Down", group: "팬·틸트",
      viewpoint: "제자리 고정 · 하늘에서 피사체로 수직 내려다봄",
      prompt: "tilt down. Movement: rotate the camera smoothly downward from one fixed point. Speed: smooth constant vertical tilt. Framing: guide frame evenly downward onto the lower subject. End: settle on a clear final composition."
    },
    {
      id: "whip-tilt-up", label: "휩 틸트 (초고속 수직 전환)", en: "Whip Tilt Vertical Snap", group: "팬·틸트",
      viewpoint: "제자리 고정 · 바닥에서 하늘로 0.3초 초고속 수직 스윙",
      prompt: "whip tilt vertical snap. Movement: snap the camera rapidly upward vertically from one fixed point with streaked vertical motion blur. Speed: instant punchy vertical whip. Framing: transition abruptly from ground detail to towering upper scene. End: lock sharply on top target."
    },
    {
      id: "dutch-angle", label: "더치 앵글 (20° 기울임)", en: "Dutch Angle (20° Canted)", group: "특수 연출",
      viewpoint: "정면 렌즈 프레임 · 수평선을 20° 기울여 긴장·불안감",
      prompt: "20-degree canted Dutch angle. Movement: slow tense push forward maintaining a tilted 20-degree horizon axis. Speed: measured unsettling drift. Framing: keep subject anchored within the slanted frame. End: hold skewed psychological tension."
    },
    {
      id: "barrel-roll", label: "배럴 롤 (360° 회전)", en: "360° Barrel Roll", group: "특수 연출",
      viewpoint: "정면 렌즈 축 중심 · 화면 전체가 360° 회전 (인셉션)",
      prompt: "360-degree camera barrel roll. Movement: rotate the camera smoothly around its central optical Z-axis. Speed: controlled hypnotic rotation. Framing: keep subject centered while the world rotates around it. End: complete full disorienting roll."
    },
    {
      id: "fpv-dive", label: "FPV 드론 급강하", en: "FPV High-Speed Dive", group: "특수 연출",
      viewpoint: "상공 1인칭 · 뱅킹 틸트로 고속 급강하 통과 비행",
      prompt: "FPV drone dive. Movement: swoop downward with slight banking turns gliding closely past the subject. Speed: fast fluid aerial flight. Framing: crisp wide-angle forward perspective. End: level out smoothly."
    },
    {
      id: "handheld", label: "핸드헬드 다큐", en: "Handheld Documentary", group: "특수 연출",
      viewpoint: "눈높이 정면 · 손으로 들고 찍은 미세 현장 흔들림",
      prompt: "handheld documentary camera. Movement: eye-level handheld framing with subtle natural organic micro-shake. Speed: responsive human rhythm. Framing: preserve authentic unpolished presence without excessive jitter. End: stay grounded on the subject."
    },
    {
      id: "snorricam", label: "스노리캠 (얼굴 고정·배경 질주)", en: "Snorricam Chest-Rig Lock", group: "특수 연출",
      viewpoint: "몸 고정 리그 · 얼굴은 정중앙 고정된 채 배경만 흔들리며 질주",
      prompt: "Snorricam chest-rig shot. Movement: camera rigidly locked facing the moving subject so face stays fixed in center while chaotic surroundings rush past behind. Speed: urgent brisk stride with kinetic jitter. Framing: tight disorienting front close-up. End: sustain intense psychological momentum."
    },
    {
      id: "first-person-pov", label: "1인칭 POV (주인공 시야)", en: "First-Person Subjective POV", group: "특수 연출",
      viewpoint: "주인공 눈 = 카메라 · 걸음 흔들림과 좌우 시선 탐색 1인칭",
      prompt: "first-person subjective POV shot. Movement: advance at eye level with natural walking bob and subtle inquisitive head turns looking around. Speed: authentic human walking cadence. Framing: viewer experiences scene directly through protagonist's eyes. End: focus cleanly on target ahead."
    },
    {
      id: "speed-ramp", label: "스피드 램프 (고속→초슬로우)", en: "Dynamic Speed Ramp", group: "특수 연출",
      viewpoint: "정면·측면 추격 · 고속 돌진하다 절정 순간 초슬로우 급감속",
      prompt: "dynamic speed ramp. Movement: rush rapidly forward toward the subject then ramp dramatically down into ultra-smooth 120fps slow motion at peak climax before accelerating out. Speed: fast-to-slow-to-fast kinetic rhythm. Framing: lock sharp focus during slow peak. End: snap cleanly forward."
    },
    {
      id: "bullet-time", label: "불릿타임 (시간 정지 회전)", en: "Bullet-Time 180° Freeze", group: "특수 연출",
      viewpoint: "눈높이 고속 선회 · 공중 입자 정지 + 카메라만 초고속 회전",
      prompt: "bullet-time frozen motion. Movement: rapidly arc the camera 180 degrees around the suspended subject while motion hangs near-frozen in mid-air. Speed: swift orbital sweep with frozen subject timing. Framing: keep subject dead center. End: lock sharply on opposite side."
    },
    {
      id: "static-locked", label: "스태틱 고정 (삼각대 정지)", en: "Static Locked Tripod", group: "특수 연출",
      viewpoint: "정면 삼각대 완전 고정 · 카메라는 미동 없이 피사체 움직임만 포착",
      prompt: "static locked tripod shot. Movement: completely motionless camera fixed on a rock-steady tripod with zero camera drift. Speed: still observational frame allowing natural subject motion, wind, and lighting shifts to carry the scene. Framing: balanced disciplined composition. End: hold steady."
    },
    {
      id: "battlefield-sweep", label: "전장 롱테이크 스윕 (끝→끝)", en: "Epic Battlefield Long-Take Sweep", group: "대규모·롱테이크",
      viewpoint: "광각 와이드 · 전장 왼쪽 끝에서 오른쪽 끝까지 무컷으로 길게 훑고 이동",
      prompt: "epic battlefield long-take sweep. Movement: unbroken continuous sweeping camera gliding across the entire wide battlefield from far left to far right with zero cuts, weaving seamlessly past foreground action. Speed: relentless cinematic momentum. Framing: expansive 24mm wide-angle depth capturing massive scale from edge to edge. End: emerge into a breathtaking wide battle panorama."
    },
    {
      id: "battlefield-charge", label: "전장 관통 돌진 원테이크", en: "Battlefield Push-Through Oner", group: "대규모·롱테이크",
      viewpoint: "눈높이 광각 · 원거리에서 전장 한가운데를 뚫고 지나가는 무컷 돌진",
      prompt: "epic single-take battlefield push-through. Movement: unbroken stabilized tracking shot charging straight forward through the heart of a massive action scene with zero cuts, weaving past foreground obstacles. Speed: intense urgent forward drive. Framing: immersive wide-angle eye-level perspective with subtle kinetic energy. End: break cleanly through into the central climax."
    },
    {
      id: "epic-aerial-sweep", label: "초대형 전장 항공 스윕", en: "Monumental Aerial Battlefield Sweep", group: "대규모·롱테이크",
      viewpoint: "고공 광각 · 전장 상공을 대각선으로 거대하게 활강하며 전체 스케일 조망",
      prompt: "monumental aerial battlefield sweep. Movement: soaring high-altitude helicopter crane shot sweeping diagonally across an enormous scale battlefield and terrain below in one unbroken take. Speed: grand majestic glide. Framing: sweeping wide-angle vista revealing vast scale and distant horizon. End: glide smoothly over the sprawling expanse."
    },
    {
      id: "battlefield-oner-arc", label: "광폭 원테이크 크레인 아크", en: "Grand Wide-Radius Oner Arc", group: "대규모·롱테이크",
      viewpoint: "광폭 반경 · 전장 속 피사체 바깥을 높낮이 주며 크게 훑는 원테이크",
      prompt: "grand wide-radius one-take sweep. Movement: unbroken continuous wide-arc crane tracking sweeping around the focal point across large-scale action with subtle rising and dipping elevation. Speed: fluid heroic cadence. Framing: expansive 24mm cinema lens balancing central subject against sprawling background scale. End: lock onto a commanding wide hero frame."
    },
    {
      id: "corridor-oner", label: "복도·골목 원테이크 추적", en: "Corridor One-Take Glide", group: "대규모·롱테이크",
      viewpoint: "눈높이 좁은 통로 · 기둥과 벽 사이를 매끄럽게 훑고 들어가는 원테이크",
      prompt: "corridor one-take tracking shot. Movement: unbroken stabilized Steadicam gliding smoothly down a narrow corridor or alley past repeating architectural pillars with zero cuts. Speed: rhythmic cinematic glide. Framing: strong central leading lines pulling viewer deep into the space. End: arrive seamlessly at the corridor climax."
    },
    {
      id: "flythrough-pass", label: "드론 플라이스루 (초고속 관통)", en: "Continuous Drone Fly-Through", group: "대규모·롱테이크",
      viewpoint: "중간 고도 광각 · 피사체와 구조물 틈을 아슬아슬하게 통과해 관통 비행",
      prompt: "continuous drone fly-through. Movement: fluid stabilized aerial camera flying straight through narrow openings and sweeping closely past the subject into the open space beyond with zero cuts. Speed: exhilarating smooth flight. Framing: crisp wide-angle forward depth. End: soar smoothly out the far side."
    },
    {
      id: "diagonal-push-in", label: "대각선 45° 사선 전진", en: "Diagonal 45° Push-In", group: "전진·후진",
      viewpoint: "우측 45° 사선 · 입체적 대각선 각도로 피사체 향해 직선 전진",
      prompt: "diagonal 45-degree push-in. Movement: glide smoothly forward along an oblique 45-degree three-quarter axis toward the subject. Speed: measured cinematic approach. Framing: emphasize dimensional side-lit depth as the frame tightens naturally. End: settle cleanly on an intimate three-quarter close-up."
    },
    {
      id: "diagonal-pull-out", label: "대각선 45° 사선 후퇴", en: "Diagonal 45° Pull-Back", group: "전진·후진",
      viewpoint: "좌측 45° 사선 · 대각선으로 비스듬히 물러나며 공간 깊이 공개",
      prompt: "diagonal 45-degree pull-back. Movement: retreat smoothly along an angled 45-degree diagonal path away from the subject. Speed: calm steady glide. Framing: peel back from a three-quarter close-up to unveil architectural depth and side context. End: rest on an expansive angled wide composition."
    },
    {
      id: "eye-extreme-push", label: "눈동자 극클로즈업 돌진", en: "Extreme Eye Close-Up Push", group: "전진·후진",
      viewpoint: "정면 눈높이 → 코앞 1.4m 초근접 익스트림 클로즈업으로 집중 전진",
      prompt: "extreme close-up eye push-in. Movement: push forward continuously from a medium portrait straight into an intense macro-close view of the subject's eyes. Speed: hypnotic steady pull. Framing: eliminate background distraction until eyes fill the screen. End: lock razor-sharp on the gaze."
    },
    {
      id: "zigzag-chase", label: "지그재그 회피 추격", en: "Zigzag Evasive Pursuit", group: "전진·후진",
      viewpoint: "저공 고속 전진 · 장애물을 좌우로 피해 꺾으며 추격하는 액션 샷",
      prompt: "zigzag evasive chase shot. Movement: surge forward rapidly while weaving sharply left and right past obstacles in dynamic pursuit. Speed: frantic high-energy sprint. Framing: urgent wide-angle action perspective with responsive banking turns. End: drive relentlessly forward."
    },
    {
      id: "reverse-dolly-zoom", label: "역 돌리 줌 (전진+광각 확장)", en: "Reverse Dolly Zoom (Expand)", group: "줌·렌즈",
      viewpoint: "정면 · 카메라 전진(→) + 렌즈 광각 축소(←) 동시 = 배경이 뒤로 쭉 확장",
      prompt: "reverse dolly zoom. Movement: physically dolly forward toward the subject while simultaneously zooming the lens outward to a wider focal length. Speed: smooth controlled counter-motion. Framing: keep subject size steady as the background stretches dramatically far away creating sudden isolation. End: hold wide surreal depth."
    },
    {
      id: "breathing-zoom", label: "호흡 펄스 마이크로 줌", en: "Breathing Pulse Micro-Zoom", group: "줌·렌즈",
      viewpoint: "정면 고정 · 숨 쉬듯 미세하게 35mm↔46mm 앞뒤 맥동하는 심리 줌",
      prompt: "subtle breathing micro-zoom. Movement: gently pulse the lens focal length slightly in and out in a slow rhythmic breathing cadence from a locked position. Speed: organic hypnotic ebb and flow. Framing: keep composition centered while inducing intimate emotional pulse. End: exhale smoothly to neutral."
    },
    {
      id: "snap-step-zoom", label: "3단 계단식 스냅 줌", en: "3-Step Rhythmic Snap Zoom", group: "줌·렌즈",
      viewpoint: "정면 고정 · 탁-탁-탁 3단계 박자로 끊어지며 급확대되는 코믹·액션 줌",
      prompt: "three-step rhythmic snap zoom. Movement: jump sharply inward in three distinct staccato focal length increments from a locked tripod. Speed: punchy beat-synced snaps with brief holds between each step. Framing: escalate rapidly from wide to medium to tight close-up. End: lock crisp on the final tight punch."
    },
    {
      id: "side-to-front-90", label: "측면→정면 90° 리빌 아크", en: "Side-to-Front 90° Reveal Arc", group: "회전·트래킹",
      viewpoint: "완전 옆모습 90° 시작 → 부드럽게 90° 돌아 정면 얼굴 공개",
      prompt: "side-to-front 90-degree reveal arc. Movement: begin at a pure 90-degree side profile and curve smoothly around to face the subject dead-on. Speed: poised dramatic reveal pace. Framing: maintain crisp eye-level distance as silhouette opens into full frontal presence. End: lock squarely on the front gaze."
    },
    {
      id: "front-to-back-180", label: "정면→등 뒤 180° 퇴장 아크", en: "Front-to-Back 180° Departure", group: "회전·트래킹",
      viewpoint: "정면 시작 → 옆면을 스쳐 피사체 등 뒤(후면)로 180° 선회",
      prompt: "front-to-back 180-degree arc. Movement: circle smoothly from the front of the subject around the side until positioned directly behind their back looking forward into the world ahead. Speed: fluid narrative transition. Framing: pivot perspective from portrait to over-the-back vista. End: hold steady behind the subject."
    },
    {
      id: "figure-eight-weave", label: "8자(∞) 입체 궤도 트래킹", en: "Figure-Eight Orbital Weave", group: "회전·트래킹",
      viewpoint: "다차원 입체 궤도 · 피사체 주변을 8자(∞) 곡선으로 높낮이 주며 유영",
      prompt: "figure-eight orbital weave. Movement: float smoothly along a continuous infinity-shaped figure-eight trajectory weaving closer and wider around the subject with subtle altitude flow. Speed: silky dreamlike Steadicam cadence. Framing: keep subject gracefully framed through ever-shifting parallax. End: glide smoothly across center."
    },
    {
      id: "low-to-high-crane-arc", label: "바닥 극로우→상공 부감 수직 호", en: "Floor-to-Sky Vertical Arc", group: "높이·항공",
      viewpoint: "바닥 30cm 극로우 시작 → 수직 반원 호를 그리며 머리 위 부감으로 상승",
      prompt: "floor-to-sky vertical crane arc. Movement: begin near floor level angled sharply upward then sweep smoothly up along a tall vertical semi-circular arc into an elevated high-angle overhead view. Speed: grand continuous lift. Framing: transform heroic upward scale into a commanding bird's-eye overview. End: hold majestically high."
    },
    {
      id: "diagonal-pan-tilt", label: "대각선 틸트·팬 스윕", en: "Diagonal Corner-to-Corner Sweep", group: "팬·틸트",
      viewpoint: "제자리 고정 · 좌측 하단에서 우측 상단으로 대각선 횡단 시선 스윕",
      prompt: "diagonal pan-and-tilt sweep. Movement: pivot smoothly from a fixed tripod simultaneously panning horizontally and tilting upward along a clean diagonal vector. Speed: graceful steady sweep. Framing: guide the viewer's eye diagonally across the full height and width of the scene. End: land crisply on the upper right focal point."
    },
    {
      id: "pendulum-arc-pan", label: "진자 스윙 아크 팬", en: "Pendulum Cradle Arc Swing", group: "팬·틸트",
      viewpoint: "정면 U자 진자 · 시계추처럼 아래로 훑고 좌우로 부드럽게 흔들리는 아크",
      prompt: "pendulum cradle swing shot. Movement: swing smoothly side-to-side along a low gentle U-shaped pendulum arc keeping the subject anchored in center. Speed: lyrical rhythmic cadence. Framing: add hypnotic cinematic sway and subtle depth parallax. End: glide evenly across the center nadir."
    },
    {
      id: "shot-reverse-whip", label: "대화 180° 샷·리버스 휩", en: "Dialogue 180° Shot-Reverse Whip", group: "팬·틸트",
      viewpoint: "중앙 축 고정 · 앞쪽 화자에서 180° 초고속 회전해 반대편 화자로 전환",
      prompt: "180-degree dialogue whip pan. Movement: whip-pan rapidly 180 degrees from one speaker straight across to the opposing counter-perspective in a single unbroken motion. Speed: crisp kinetic whip with brief motion streak. Framing: land squarely on the reverse eye-line. End: lock sharply on the listener's reaction."
    },
    {
      id: "horizon-scan-360", label: "제자리 360° 파노라마 팬", en: "360° Stationary Panorama Pan", group: "팬·틸트",
      viewpoint: "제자리 삼각대 고정 · 카메라가 한 자리에서 360° 전체 주변 공간을 순회",
      prompt: "360-degree stationary panorama pan. Movement: rotate smoothly a full 360 degrees horizontally around a fixed central tripod point surveying the entire surrounding environment. Speed: steady observational pace. Framing: maintain a strictly level horizon throughout the full sweep. End: return cleanly to the opening vista."
    },
    {
      id: "impact-recoil-shake", label: "충격·폭발 반동 셰이크", en: "Impact & Explosion Recoil Shake", group: "특수 연출",
      viewpoint: "정면 근접 · 강한 타격·폭발 순간 카메라가 뒤로 밀리며 격렬히 진동",
      prompt: "explosive impact recoil shake. Movement: camera absorbs a sudden violent shockwave jolting sharply backward with intense high-frequency kinetic vibration before stabilizing. Speed: instantaneous percussive burst decaying into heavy tremor. Framing: visceral action framing conveying raw physical force. End: recover focus on the aftermath."
    },
    {
      id: "battlefield-retreat-lead", label: "대규모 진격 전면 후퇴 원테이크", en: "Advancing Army Front Retreat Oner", group: "대규모·롱테이크",
      viewpoint: "광각 정면 저공 · 몰려오는 대군·주인공 앞에서 고속 후진하며 규모 포착",
      prompt: "advancing front retreat long-take. Movement: track rapidly backward across open battlefield terrain directly ahead of a surging charge with zero cuts. Speed: urgent driving reverse glide. Framing: wide 24mm low-angle lens capturing relentless oncoming wave and towering scale. End: sustain roaring momentum."
    },
    {
      id: "sky-to-ground-plunge-oner", label: "상공→지상 급강하 전장 합류 원테이크", en: "Sky-to-Ground Battle Join Oner", group: "대규모·롱테이크",
      viewpoint: "초고공 9m 시작 → 수직·사선으로 급강하해 지상 눈높이 액션으로 바로 합류",
      prompt: "sky-to-ground plunge one-take. Movement: swoop continuously down from a towering high-altitude battlefield overview directly into ground-level eye-height tracking right beside the hero with zero cuts. Speed: exhilarating smooth dive transitioning to urgent ground pace. Framing: seamlessly bridge colossal war scale and intimate action. End: lock into street-level pursuit."
    },
    {
      id: "city-wall-glide-oner", label: "성벽·고층빌딩 초장거리 횡단", en: "Monumental Wall-Line Lateral Oner", group: "대규모·롱테이크",
      viewpoint: "중고도 광각 · 거대한 성벽·도시 스카이라인 앞을 끝없이 평행 횡단 스윕",
      prompt: "monumental architectural lateral long-take. Movement: glide continuously sideways at mid-altitude along an immense fortress wall or urban skyline revealing vast repeating scale in one unbroken shot. Speed: stately grand helicopter cadence. Framing: crisp 24mm wide perspective emphasizing colossal horizontal depth. End: sail smoothly into open horizon."
    },
    {
      id: "war-trench-weave-oner", label: "참호·장애물 저공 관통 원테이크", en: "Low Trench Weave Continuous Oner", group: "대규모·롱테이크",
      viewpoint: "허리 높이 저공 · 좁은 참호·기둥 사이를 낮게 굽이치며 돌파하는 원테이크",
      prompt: "low trench weave one-take. Movement: stay crouched low tracking continuously through narrow trench walls and tight obstacles with subtle handheld urgency and zero cuts. Speed: brisk tactical push forward. Framing: claustrophobic wide-angle immersion with foreground barriers rushing past lens. End: burst out into the open clearing."
    },
    {
      id: "kubrick-one-point", label: "쿠브릭 1점 소실점 대칭 전진", en: "Kubrick One-Point Symmetry", group: "감독 시그니처",
      viewpoint: "완벽 좌우 대칭 · 화면 정중앙 1점 소실점을 향해 냉정하게 직선 전진",
      prompt: "Kubrick one-point perspective tracking shot. Movement: glide forward along a mathematically centered symmetrical axis straight toward the central vanishing point. Speed: eerie mechanical steadiness with zero shake. Framing: razor-sharp architectural symmetry framing the subject dead-center. End: hold stark hypnotic balance."
    },
    {
      id: "wes-anderson-snap", label: "웨스 앤더슨 직각 횡이동 스냅", en: "Wes Anderson Flat Snap Track", group: "감독 시그니처",
      viewpoint: "완전 평면 정면 · 직각 레일 위를 뚝뚝 끊어지듯 정밀하게 좌우 이동·정지",
      prompt: "Wes Anderson planar lateral track. Movement: snap smoothly sideways along a strictly flat perpendicular plane pausing squarely on centered tableau compositions. Speed: crisp deadpan rhythmic slide-and-stop cadence. Framing: storybook flat symmetry with clean perpendicular horizon. End: lock dead-center with storybook precision."
    },
    {
      id: "michael-bay-hero", label: "마이클 베이 360° 로우 히어로 스핀", en: "Michael Bay 360° Hero Spin", group: "감독 시그니처",
      viewpoint: "지면 극로우 45cm · 영웅 주변을 360° 초박력 고속 상승 선회",
      prompt: "Michael Bay heroic low-angle 360-degree spin. Movement: whip swiftly 360 degrees around the subject from extreme low ground level angled sharply upward while gently rising. Speed: exhilarating high-octane blockbuster sweep. Framing: dramatic wide-angle heroic silhouette towering against the sky. End: snap boldly onto the hero's front stance."
    },
    {
      id: "tarantino-trunk", label: "타란티노 트렁크 박스 올려다봄", en: "Tarantino Trunk Upward Shot", group: "감독 시그니처",
      viewpoint: "바닥 상자·트렁크 내부 · 좁은 아래 공간에서 위 피사체를 수직 올려다봄",
      prompt: "Tarantino trunk low-angle perspective. Movement: hold low inside a recessed floor-level box angled steeply upward at the looming subject peering down toward the lens. Speed: tense minimal drift with slight forward settle. Framing: bold 24mm wide upward distortion making the subject dominate the frame. End: lock menacing upward gaze."
    },
    {
      id: "spielberg-oner", label: "스필버그 콤보 원너 (전진→아크→후퇴)", en: "Spielberg Push-Arc-Pull Oner", group: "감독 시그니처",
      viewpoint: "무컷 3단 복합 무빙 · 정면 전진 → 측면 90° 아크 → 와이드 후퇴까지 1컷",
      prompt: "Spielberg fluid narrative one-take. Movement: push smoothly inward toward the subject, pivot seamlessly into a graceful 90-degree side arc, then pull back into an expressive wide reveal with zero cuts. Speed: effortless invisible cinematic choreography. Framing: evolve organically from wide to intimate close-up to emotional vista. End: rest on a resonant balanced frame."
    },
    {
      id: "hitchcock-spiral-drop", label: "히치콕 나선 현기증 하강", en: "Hitchcock Vertigo Spiral Drop", group: "감독 시그니처",
      viewpoint: "머리 위 90° 탑다운 · 빙글빙글 회전하며 피사체를 향해 소용돌이 급하강",
      prompt: "Hitchcock dizzying spiral descent. Movement: descend straight downward from high overhead while rotating continuously around the vertical optical axis toward the subject below. Speed: escalating hypnotic spiral drop. Framing: disorienting top-down vortex pulling the viewer inward. End: lock tightly overhead in suspense."
    },
    {
      id: "nolan-imax-roll", label: "놀란 IMAX 무중력 수평선 회전", en: "Nolan IMAX Rotating Horizon", group: "감독 시그니처",
      viewpoint: "광각 IMAX 전진 · 천천히 전진하면서 수평선 전체가 90°씩 무중력 회전",
      prompt: "Nolan IMAX rotating corridor shot. Movement: track steadily forward on a crisp wide IMAX lens while slowly rotating the camera roll axis so walls and floor trade places effortlessly. Speed: weighty monumental cadence. Framing: razor-sharp large-format scale defying gravity. End: stabilize on an inverted architectural horizon."
    },
    {
      id: "villeneuve-monolith", label: "빌뇌브 거대 스케일 초저속 부감", en: "Villeneuve Monolithic Drift", group: "감독 시그니처",
      viewpoint: "고공 광활 원경 · 압도적 공간 속에서 초저속으로 미끄러지는 명상적 부감",
      prompt: "Villeneuve monolithic scale drift. Movement: float almost imperceptibly sideways and slightly upward from a vast distant elevated vantage. Speed: meditative ultra-slow monumental glide. Framing: dwarf the tiny human figure against immense towering geometry and empty negative space. End: linger in awe-inspiring stillness."
    },
    {
      id: "fincher-mechanical", label: "핀처 기계식 정밀 동기 추적", en: "Fincher Mechanical Locked Track", group: "감독 시그니처",
      viewpoint: "로봇 암 정밀 동기 · 피사체 움직임에 1mm 오차 없이 동기화된 냉철한 추적",
      prompt: "Fincher precision motion-control track. Movement: glide along a hyper-precise mechanical rail synchronized flawlessly to the subject's exact speed and tilt with zero human drift. Speed: surgical clinical precision. Framing: razor-clean dark geometric balance keeping subject locked in exact frame grid. End: halt with mechanical exactness."
    },
    {
      id: "wong-kar-wai-drift", label: "왕가위 몽환 근접 표류 핸드헬드", en: "Wong Kar-wai Dreamy Close Drift", group: "감독 시그니처",
      viewpoint: "초근접 28mm 감성 핸드헬드 · 인물 곁을 취한 듯 부드럽게 감싸며 표류",
      prompt: "Wong Kar-wai intimate drifting handheld shot. Movement: hover closely around the subject with languid swaying handheld drift and soft off-center framing. Speed: dreamy melancholic rhythm with subtle float. Framing: expressive shallow-depth off-axis intimacy capturing fleeting glances. End: linger softly beside the silhouette."
    },
    {
      id: "dronie-pull-rise", label: "드로니 (대각선 후진 상승)", en: "Dronie Diagonal Pull-Rise", group: "드론·액션",
      viewpoint: "정면 클로즈업 시작 → 피사체를 보며 대각선 뒤쪽 하늘로 멀어지며 상승",
      prompt: "classic dronie pull-back ascent. Movement: start close at eye level then fly smoothly backward and upward along a 45-degree diagonal climb keeping the subject framed below. Speed: steady accelerating drone lift. Framing: expand from personal portrait into sweeping panoramic landscape. End: hold high distant aerial vista."
    },
    {
      id: "drone-rocket-up", label: "드론 로켓 수직 급상승", en: "Drone Rocket Vertical Blast", group: "드론·액션",
      viewpoint: "머리 위 90° 아래 고정 · 로켓처럼 하늘로 수직 초고속 발사 상승",
      prompt: "drone rocket vertical ascent. Movement: point lens strictly straight downward and rocket rapidly straight up into high altitude away from the subject. Speed: swift exhilarating vertical acceleration. Framing: shrink the subject rapidly into tiny center detail amid expanding macro-terrain. End: hover cleanly at high altitude."
    },
    {
      id: "drone-helix-down", label: "드론 헬릭스 하강 나선", en: "Drone Helix Descending Spiral", group: "드론·액션",
      viewpoint: "고공 원거리 시작 → 바깥에서 안쪽으로 나선형 회전하며 피사체로 하강 접근",
      prompt: "descending helix spiral drone shot. Movement: circle wide from high altitude while spiraling smoothly inward and downward tightening onto the subject. Speed: sweeping cinematic descent. Framing: narrow seamlessly from vast landscape overview to intimate eye-level reveal. End: settle cleanly close to the subject."
    },
    {
      id: "drone-boomerang", label: "드론 부메랑 타원 비행", en: "Drone Boomerang Elliptical Loop", group: "드론·액션",
      viewpoint: "피사체 정면 시작 → 뒤쪽 상공으로 크게 타원 궤도를 돌고 다시 제자리 복귀",
      prompt: "drone boomerang elliptical sweep. Movement: launch smoothly outward and upward along an angled oval loop around the subject, cresting high behind before curving seamlessly back to the start. Speed: fluid continuous aerial curve. Framing: dynamic rising-and-falling parallax keeping subject locked center. End: return gracefully to opening frame."
    },
    {
      id: "low-surface-skim", label: "저공 수면·지면 고속 스키밍", en: "Low-Altitude Surface Skim", group: "드론·액션",
      viewpoint: "바닥 25cm 초저공 · 물 위·도로 위를 스치듯 초고속 수평 활강 통과",
      prompt: "ultra-low surface skimming glide. Movement: fly razor-close inches above the ground or water surface at high speed skimming straight past the subject. Speed: thrilling rapid horizontal rush. Framing: extreme wide-angle ground texture streaking smoothly beneath horizon. End: glide seamlessly past into open distance."
    },
    {
      id: "crest-peek-reveal", label: "능선·지붕 너머 상승 리빌", en: "Crest & Roofline Peek-Over", group: "드론·액션",
      viewpoint: "앞 장애물 뒤 낮은 위치 → 수직 상승해 너머의 피사체와 거대 전경 공개",
      prompt: "horizon crest peek-over reveal. Movement: rise smoothly upward from behind a low foreground ridge or roofline while gliding forward to reveal the subject and expansive vista beyond. Speed: suspenseful majestic ascent. Framing: peel away the foreground barrier to unveil a dramatic new world. End: soar smoothly forward over the crest."
    },
    {
      id: "doorway-push-through", label: "문틀·창문 관통 진입", en: "Doorway / Window Push-Through", group: "드론·액션",
      viewpoint: "어두운 프레임 밖 → 문틀·창문 경계를 매끄럽게 통과해 실내 피사체로 진입",
      prompt: "doorway push-through shot. Movement: glide seamlessly straight forward through a framed doorway or window threshold entering the interior space toward the subject. Speed: smooth inviting continuous push. Framing: use dark framing edges as a natural portal transition into bright subject clarity. End: settle inside on a clean medium frame."
    },
    {
      id: "pillar-slalom-weave", label: "기둥 사이 고속 슬라럼 비행", en: "High-Speed Pillar Slalom Weave", group: "드론·액션",
      viewpoint: "중저공 고속 FPV · 좌우 기둥과 장애물 사이를 S자로 아슬아슬하게 통과",
      prompt: "high-speed pillar slalom weave. Movement: bank and weave smoothly in a sinuous S-curve threading closely between architectural pillars toward and past the subject. Speed: nimble acrobatic FPV flight. Framing: kinetic banking horizon amplifying speed and spatial proximity. End: level out smoothly into open air."
    },
    {
      id: "corkscrew-dive", label: "코르크스크류 나선 회전 돌진", en: "Corkscrew Barrel-Push Dive", group: "드론·액션",
      viewpoint: "상공 원거리 → 360° 배럴 롤 회전하면서 동시에 피사체를 향해 고속 돌진",
      prompt: "corkscrew spiral barrel-dive. Movement: plunge forward rapidly toward the subject while spinning continuously around the optical roll axis like a corkscrew. Speed: high-adrenaline acrobatic dive. Framing: dynamic wide-angle tunnel effect spinning around the central target. End: snap upright sharply on arrival."
    },
    {
      id: "freefall-plunge", label: "자유낙하 수직 급강하", en: "Free-Fall Vertical Plunge", group: "드론·액션",
      viewpoint: "초고공 10m → 중력에 끌려 떨어지듯 수직 직하강하는 극한 낙하 샷",
      prompt: "vertical free-fall plunge shot. Movement: drop straight downward from extreme height looking steeply down toward the subject with accelerating gravitational rush. Speed: breathtaking rapid vertical fall easing sharply before impact. Framing: vertigo-inducing straight-down perspective. End: arrest descent smoothly near the subject."
    },
    {
      id: "ots-dialogue", label: "어깨너머 OTS 대화 샷", en: "Over-The-Shoulder Dialogue", group: "CF·대화·스릴러",
      viewpoint: "전경 인물 어깨 너머 · 앞쪽 흐린 어깨를 걸치고 상대 피사체 얼굴 집중",
      prompt: "over-the-shoulder (OTS) dialogue shot. Movement: subtle gentle breathing drift positioned behind a soft-focus foreground shoulder framing the facing subject cleanly. Speed: calm conversational stillness. Framing: classic rule-of-thirds cinema dialogue depth connecting two characters. End: hold attentive eye-line."
    },
    {
      id: "back-to-front-reveal", label: "뒷모습→정면 180° 반전 리빌", en: "Back-to-Front 180° Reveal", group: "CF·대화·스릴러",
      viewpoint: "완전 등 뒤(후면) 시작 → 180° 크게 돌아 정면 얼굴을 드라마틱하게 공개",
      prompt: "back-to-front 180-degree hero reveal. Movement: start directly behind the subject's back and arc smoothly 180 degrees around to reveal their front face and expression. Speed: dramatic poised sweep. Framing: shift from mysterious silhouette into a commanding frontal portrait. End: lock cleanly face-to-face."
    },
    {
      id: "full-body-scan-up", label: "발끝→얼굴 풀바디 수직 스캔", en: "Full-Body Vertical Scan Up", group: "CF·대화·스릴러",
      viewpoint: "바닥 신발 높이 시작 → 카메라 몸체 자체가 머리까지 수직 상승 스캔",
      prompt: "full-body vertical pedestal scan. Movement: start close at foot level and elevate smoothly upward along the entire vertical silhouette from shoes through outfit up to the eyes. Speed: sleek fashion editorial lift. Framing: maintain crisp close-medium framing throughout the ascent. End: settle confidently on the face."
    },
    {
      id: "product-turntable-360", label: "CF 제품 360° 턴테이블", en: "Commercial 360° Product Spin", group: "CF·대화·스릴러",
      viewpoint: "스튜디오 테이블 눈높이 · 85mm 망원으로 제품을 매끄럽게 360° 정속 회전",
      prompt: "commercial tabletop 360-degree product turntable. Movement: orbit smoothly 360 degrees at precise table height with an 85mm cinema lens showcasing every specular highlight and surface contour. Speed: silky luxury ad cadence. Framing: razor-clean centered commercial hero shot with creamy shallow bokeh. End: complete seamless loop."
    },
    {
      id: "macro-edge-sweep", label: "매크로 제품 엣지 초근접 스윕", en: "Macro Product Edge Glide", group: "CF·대화·스릴러",
      viewpoint: "초근접 1.6m 매크로 · 피사체 윤곽과 질감을 바로 앞에서 미세하게 훑고 이동",
      prompt: "macro product edge sweep. Movement: glide inches away across the contours and surface textures of the subject on a razor-thin focal plane. Speed: ultra-smooth luxury commercial drift. Framing: intimate macro detail revealing crisp edges, specular glints, and craftsmanship. End: glide cleanly off the key highlight."
    },
    {
      id: "flatlay-slow-push", label: "90° 플랫레이 천천히 줌인", en: "90° Flat-Lay Slow Push-In", group: "CF·대화·스릴러",
      viewpoint: "완전 수직 90° 탑다운 · 회전 없이 위에서 아래로 정직하게 천천히 직진 접근",
      prompt: "90-degree flat-lay slow push-in. Movement: descend straight downward vertically from directly overhead pointing strictly 90 degrees down with zero rotation. Speed: serene editorial studio pace. Framing: crisp symmetrical tabletop flat-lay tightening smoothly onto central detail. End: lock cleanly overhead."
    },
    {
      id: "zero-gravity-drift", label: "무중력 우주 부유 드리프트", en: "Zero-Gravity Floating Drift", group: "CF·대화·스릴러",
      viewpoint: "무중력 3축 유영 · 중력이 없는 듯 완만하게 떠다니며 살짝 기울어지는 드리프트",
      prompt: "zero-gravity floating drift. Movement: float weightlessly around the subject with slow dreamlike three-axis drift and gentle horizon roll as if suspended in space. Speed: ethereal weightless suspension. Framing: hypnotic fluid balance unhindered by gravity. End: drift softly into serene stillness."
    },
    {
      id: "boat-wave-roll", label: "파도·배 출렁임 롤링", en: "Ocean Boat Sway & Roll", group: "CF·대화·스릴러",
      viewpoint: "선상 눈높이 · 파도를 타듯 상하 출렁임과 좌우 완만한 롤링이 반복되는 시점",
      prompt: "ocean boat wave sway and roll. Movement: gently heave upward and downward while rolling softly side-to-side like a camera mounted on a boat riding ocean swells. Speed: rhythmic maritime swell cadence. Framing: keep subject grounded in frame while the horizon rises and dips naturally. End: sustain oceanic motion."
    },
    {
      id: "corner-peek-reveal", label: "코너·벽 뒤 훔쳐보기 리빌", en: "Corner Peek-Around Reveal", group: "CF·대화·스릴러",
      viewpoint: "왼쪽 벽·기둥 뒤 은신 → 천천히 옆으로 고개를 내밀어 피사체 포착",
      prompt: "suspenseful corner peek-around reveal. Movement: start concealed behind a close dark foreground wall edge then lean smoothly sideways around the corner to spy the subject beyond. Speed: cautious stealthy creep. Framing: keep soft foreground wall framing one edge for voyeuristic thriller tension. End: hold quietly on the target."
    },
    {
      id: "upside-down-flip", label: "180° 상하 반전 (업사이드다운)", en: "180° Upside-Down World Flip", group: "CF·대화·스릴러",
      viewpoint: "정면 시작 → 화면이 부드럽게 180° 완전히 뒤집혀 천장과 바닥이 역전",
      prompt: "180-degree upside-down camera inversion. Movement: rotate smoothly 180 degrees around the optical axis flipping the entire frame completely upside down while gliding gently forward. Speed: eerie deliberate inversion. Framing: disorienting surreal symmetry turning gravity on its head. End: hold steadily completely inverted."
    }
  ];

  const LIGHTS = [
    {
      id: "none", label: "조명 추가 안 함 (원본 유지)", en: "Keep Reference Lighting",
      skyTop: "#14161c", skyBot: "#0b0c10", grid: "rgba(226,248,85,0.14)",
      keyCol: [236, 238, 232], rimCol: [226, 248, 85], ambient: [56, 58, 62],
      keyDir: [0.45, 0.75, -0.5], pillarCol: [30, 33, 40], pillarEdge: "rgba(226,248,85,0.28)",
      prompt: ""
    },
    {
      id: "neon", label: "네온 림라이트", en: "Neon Rim Lighting",
      skyTop: "#060913", skyBot: "#121a2d", grid: "rgba(45,212,191,0.18)",
      keyCol: [56, 224, 208], rimCol: [236, 72, 153], ambient: [28, 38, 58],
      keyDir: [0.6, 0.5, -0.6], pillarCol: [18, 28, 48], pillarEdge: "rgba(56,224,208,0.45)",
      prompt: "cinematic cyan and magenta neon rim lighting outlining the silhouette"
    },
    {
      id: "golden", label: "골든아워 역광", en: "Golden Hour Backlight",
      skyTop: "#1a120b", skyBot: "#472814", grid: "rgba(251,191,36,0.16)",
      keyCol: [255, 186, 82], rimCol: [255, 130, 56], ambient: [52, 36, 24],
      keyDir: [-0.3, 0.45, 0.85], pillarCol: [42, 26, 18], pillarEdge: "rgba(251,191,36,0.42)",
      prompt: "warm golden hour backlight with luminous rim highlights and subtle sun flare"
    },
    {
      id: "noir", label: "키아로스쿠로 누아르", en: "Chiaroscuro Noir",
      skyTop: "#050607", skyBot: "#0d0f11", grid: "rgba(255,255,255,0.1)",
      keyCol: [235, 240, 245], rimCol: [70, 82, 96], ambient: [12, 14, 16],
      keyDir: [0.95, 0.25, -0.15], pillarCol: [14, 16, 18], pillarEdge: "rgba(255,255,255,0.22)",
      prompt: "dramatic chiaroscuro low-key side lighting carving deep high-contrast shadows"
    },
    {
      id: "blue", label: "블루아워 새벽", en: "Blue Hour Twilight",
      skyTop: "#070f21", skyBot: "#14274a", grid: "rgba(147,197,253,0.16)",
      keyCol: [147, 197, 253], rimCol: [251, 191, 36], ambient: [26, 40, 68],
      keyDir: [-0.5, 0.7, -0.4], pillarCol: [16, 27, 46], pillarEdge: "rgba(147,197,253,0.35)",
      prompt: "serene blue hour deep twilight ambience with cool shadows"
    },
    {
      id: "studio", label: "하이키 스튜디오", en: "Clean Studio Softbox",
      skyTop: "#151a18", skyBot: "#242c28", grid: "rgba(110,231,183,0.16)",
      keyCol: [242, 248, 245], rimCol: [110, 231, 183], ambient: [72, 82, 78],
      keyDir: [0.2, 0.85, -0.5], pillarCol: [32, 40, 37], pillarEdge: "rgba(110,231,183,0.3)",
      prompt: "clean commercial studio softbox lighting with minimal soft shadows"
    }
  ];

  const EXPRESSIONS = [
    { id: "none", label: "표정 없음(기본)", prompt: "" },
    { id: "micro", label: "미세 표정 전환", prompt: "subtle natural micro-expression shift, glistening eyes, soft breathing motion" },
    { id: "smile", label: "따뜻한 눈웃음", prompt: "expression gradually softens from neutral into a genuine warm smile reaching the eyes" },
    { id: "tears", label: "눈물 고임 (슬픔)", prompt: "holding back tears with glassy glistening eyes, slight quiver of the lower lip" },
    { id: "anger", label: "차가운 분노", prompt: "clenched jaw, brows knit downward in cold simmering anger, unwavering piercing stare" },
    { id: "shock", label: "충격·깨달음", prompt: "eyes widening slightly in sudden realization, sharp intake of breath, frozen stillness" },
    { id: "turn", label: "뒤돌아 카메라 직시", prompt: "slowly turns head over shoulder to lock direct magnetic eye contact with the camera lens" }
  ];

  const SUBJECTS = [
    { id: "human", label: "인물 모델 (3D 두상)" },
    { id: "product", label: "스튜디오 향수병" },
    { id: "sphere", label: "시네마 기준 구(●)" }
  ];

  const POSES = [
    { id: "neutral", label: "차렷 자세", group: "기본·패션", en: "standing upright in neutral stance" },
    { id: "hips", label: "허리에 손", group: "기본·패션", en: "standing confidently with hands on hips" },
    { id: "crossed", label: "팔짱 끼기", group: "기본·패션", en: "standing with arms crossed over chest" },
    { id: "contrapposto", label: "모델 포즈", group: "기본·패션", en: "standing in classic contrapposto fashion pose" },
    { id: "power-stance", label: "당당한 와이드", group: "기본·패션", en: "wide heroic power stance" },
    { id: "runway-walk", label: "워킹 (전진)", group: "기본·패션", en: "mid-stride runway walking pose" },
    { id: "look-back", label: "뒤돌아보기", group: "기본·패션", en: "turning to look back over shoulder toward camera" },
    { id: "hand-pocket", label: "한 손 허리·여유", group: "일상·대화", en: "relaxed stance with one hand at hip and weight shifted" },
    { id: "wave", label: "손 흔들기", group: "일상·대화", en: "raising one hand high waving hello" },
    { id: "point-forward", label: "앞 가리키기", group: "일상·대화", en: "pointing arm forward decisively" },
    { id: "hands-behind", label: "뒷짐 지기", group: "일상·대화", en: "standing calmly with hands clasped behind back" },
    { id: "stretch-up", label: "만세·환호", group: "일상·대화", en: "raising both arms upward in open celebration" },
    { id: "thinking", label: "턱 괴고 고민", group: "일상·대화", en: "resting chin on hand in deep thought" },
    { id: "sprint", label: "전력 질주 (달리기)", group: "동작·액션", en: "dynamic full-speed sprinting stride" },
    { id: "hero-landing", label: "히어로 착지 (웅크림)", group: "동작·액션", en: "low superhero landing crouch on one hand" },
    { id: "boxing-guard", label: "전투·가드 자세", group: "동작·액션", en: "combat fighting stance with fists raised in guard" },
    { id: "sitting", label: "의자 앉기", group: "앉기·무릎·눕기", en: "seated upright on chair" },
    { id: "kneel", label: "한쪽 무릎 꿇기", group: "앉기·무릎·눕기", en: "kneeling down on one knee" },
    { id: "floor-sit", label: "바닥 앉기", group: "앉기·무릎·눕기", en: "sitting relaxed on the ground" },
    { id: "reclining", label: "기대어 눕기 (휴식)", group: "앉기·무릎·눕기", en: "reclining and lying back comfortably" }
  ];

  const MOTIONS = [
    { id: "none", label: "정지", en: "" },
    { id: "idle", label: "대기", en: "Subject action: breathing gently in a relaxed idle stance" },
    { id: "walk", label: "걷기", en: "Subject action: walking steadily forward with natural arm and leg swing" },
    { id: "run", label: "달리기", en: "Subject action: running dynamically forward with energetic stride and momentum" }
  ];

  const MAX_STAGE_PROPS = 10;
  const SCENE_PROPS = [
    { id: "mannequin", label: "사람 추가", icon: "🧍", shortMini: "P", en: "additional person figure", defaultY: 0 },
    { id: "car", label: "자동차 모형", icon: "🚗", shortMini: "차", en: "sleek sports sedan car", defaultY: 0 },
    { id: "plane", label: "비행기 모형", icon: "✈️", shortMini: "비", en: "jet aircraft", defaultY: 1.4 },
    { id: "boat", label: "배 · 요트", icon: "🛥️", shortMini: "배", en: "luxury yacht boat", defaultY: 0 },
    { id: "table", label: "카페 탁자", icon: "☕", shortMini: "탁", en: "round cafe table with two chairs", defaultY: 0 },
    { id: "dining", label: "식탁 세트", icon: "🍽️", shortMini: "식", en: "dining table with chairs", defaultY: 0 }
  ];

  const SCENE_PRESETS = [
    { id: "solo", label: "단독(기본)", items: [] },
    {
      id: "crowd",
      label: "여러 명(3인)",
      items: [
        { type: "mannequin", x: 1.45, y: 0, z: -0.15, rotDeg: -65, scale: 1.0, pose: "crossed" },
        { type: "mannequin", x: -1.45, y: 0, z: 0.25, rotDeg: 55, scale: 1.0, pose: "hips" }
      ]
    },
    {
      id: "ots2",
      label: "2인 대면 갈등",
      items: [
        { type: "mannequin", x: 0.45, y: 0, z: -1.55, rotDeg: 170, scale: 1.0, pose: "crossed" }
      ]
    },
    {
      id: "walk2",
      label: "2인 동행",
      items: [
        { type: "mannequin", x: 1.05, y: 0, z: 0.15, rotDeg: -8, scale: 1.0, pose: "neutral" }
      ]
    },
    {
      id: "dining",
      label: "식탁 씬",
      items: [
        { type: "dining", x: 2.05, y: 0, z: 0.45, rotDeg: 90, scale: 1.0 },
        { type: "mannequin", x: 1.35, y: 0, z: 0.00, rotDeg: 90, scale: 1.0, pose: "sitting" },
        { type: "mannequin", x: 2.75, y: 0, z: 0.00, rotDeg: -90, scale: 1.0, pose: "sitting" }
      ]
    },
    {
      id: "car",
      label: "자동차 옆",
      items: [{ type: "car", x: 2.15, y: 0, z: 0.85, rotDeg: -32, scale: 1.0 }]
    },
    {
      id: "runway",
      label: "비행기 상공",
      items: [{ type: "plane", x: 2.15, y: 1.85, z: 2.65, rotDeg: -42, scale: 1.0 }]
    },
    {
      id: "yacht",
      label: "요트·선착장",
      items: [{ type: "boat", x: 2.35, y: 0, z: 1.55, rotDeg: -48, scale: 1.0 }]
    }
  ];

  const LONGTAKE_SHOWCASES = [
    {
      id: "hollywood-8s",
      label: "🎬 헐리웃 8초 3막 원테이크 (Veo·Omni 추천)",
      poseId: "hero-landing",
      lightId: "neon",
      lensMm: 24,
      speed: 1.0,
      atmospheres: ["heavy-rain", "embers-sparks", "battle-smoke", "neon-wet-glow"],
      props: [
        { type: "car", x: 2.35, y: 0, z: 1.05, rotDeg: -38, scale: 1.0 },
        { type: "mannequin", x: -1.75, y: 0, z: 0.45, rotDeg: 65, scale: 1.0, pose: "boxing-guard" },
        { type: "mannequin", x: 1.45, y: 0, z: -1.45, rotDeg: -125, scale: 1.0, pose: "power-stance" },
        { type: "plane", x: -0.6, y: 3.1, z: 3.8, rotDeg: -32, scale: 1.0 }
      ],
      sequence: [
        { moveId: "low-orbit", yaw: 0.0, pitch: -0.34, zoomScale: 0.80, duration: 2.5, transition: 0.5 },
        { moveId: "bullet-time", yaw: 0.35, pitch: 0.05, zoomScale: 0.90, duration: 2.5, transition: 0.5 },
        { moveId: "spiral-rise-orbit", yaw: 1.15, pitch: 0.56, zoomScale: 2.25, duration: 3.0, transition: 0.0 }
      ]
    },
    {
      id: "blockbuster",
      label: "🔥 X 쇼케이스 8컷 원테이크 (18.4초)",
      poseId: "hero-landing",
      lightId: "neon",
      lensMm: 24,
      speed: 1.15,
      atmospheres: ["embers-sparks", "neon-wet-glow", "battle-smoke"],
      props: [
        { type: "car", x: 2.35, y: 0, z: 1.05, rotDeg: -38, scale: 1.0 },
        { type: "mannequin", x: -1.75, y: 0, z: 0.45, rotDeg: 65, scale: 1.0, pose: "boxing-guard" },
        { type: "mannequin", x: 1.45, y: 0, z: -1.45, rotDeg: -125, scale: 1.0, pose: "power-stance" },
        { type: "plane", x: -0.6, y: 3.1, z: 3.8, rotDeg: -32, scale: 1.0 }
      ],
      sequence: [
        { moveId: "sky-to-ground-plunge-oner", yaw: -0.65, pitch: 0.68, zoomScale: 1.75, duration: 2.4, transition: 0.6 },
        { moveId: "low-orbit", yaw: -0.25, pitch: -0.34, zoomScale: 0.92, duration: 2.2, transition: 0.5 },
        { moveId: "bullet-time", yaw: 0.35, pitch: 0.04, zoomScale: 0.85, duration: 2.0, transition: 0.4 },
        { moveId: "dolly-zoom", yaw: 0.05, pitch: -0.04, zoomScale: 0.78, duration: 2.2, transition: 0.6 },
        { moveId: "nolan-imax-roll", yaw: 0.75, pitch: 0.14, zoomScale: 1.12, duration: 2.4, transition: 0.6 },
        { moveId: "spiral-rise-orbit", yaw: 1.45, pitch: 0.42, zoomScale: 1.38, duration: 2.2, transition: 0.6 },
        { moveId: "corkscrew-dive", yaw: 0.28, pitch: 0.22, zoomScale: 0.88, duration: 2.2, transition: 0.6 },
        { moveId: "michael-bay-hero", yaw: 0.0, pitch: -0.38, zoomScale: 0.96, duration: 2.8, transition: 0.6 }
      ]
    },
    {
      id: "fpv-action",
      label: "⚡ FPV 드론·고속 추격 6컷 (14.0초)",
      poseId: "sprint",
      lightId: "golden",
      lensMm: 18,
      speed: 1.3,
      atmospheres: ["sunbeams-dust", "strong-wind"],
      props: [
        { type: "mannequin", x: -1.55, y: 0, z: -0.85, rotDeg: 22, scale: 1.0, pose: "sprint" },
        { type: "mannequin", x: 1.75, y: 0, z: -1.1, rotDeg: -18, scale: 1.0, pose: "runway-walk" },
        { type: "plane", x: 0.9, y: 2.7, z: 3.4, rotDeg: -42, scale: 1.0 }
      ],
      sequence: [
        { moveId: "crest-peek-reveal", yaw: 0.2, pitch: -0.15, zoomScale: 1.4, duration: 2.2, transition: 0.5 },
        { moveId: "fpv-dive", yaw: -0.45, pitch: 0.48, zoomScale: 1.25, duration: 2.4, transition: 0.5 },
        { moveId: "low-surface-skim", yaw: 0.35, pitch: -0.28, zoomScale: 0.9, duration: 2.2, transition: 0.4 },
        { moveId: "whip-pan", yaw: -0.65, pitch: 0.05, zoomScale: 0.88, duration: 1.6, transition: 0.3 },
        { moveId: "speed-ramp", yaw: 0.12, pitch: -0.1, zoomScale: 0.82, duration: 2.6, transition: 0.5 },
        { moveId: "gods-eye-ascent", yaw: 0.0, pitch: 0.78, zoomScale: 1.85, duration: 3.0, transition: 0.6 }
      ]
    },
    {
      id: "luxury-mv",
      label: "💎 하이엔드 누아르·뮤비 6컷 (15.2초)",
      poseId: "contrapposto",
      lightId: "noir",
      lensMm: 50,
      speed: 0.95,
      atmospheres: ["heavy-rain", "neon-wet-glow", "lens-raindrops"],
      props: [
        { type: "car", x: -2.4, y: 0, z: 1.5, rotDeg: 36, scale: 1.0 },
        { type: "table", x: 1.85, y: 0, z: 0.45, rotDeg: -20, scale: 1.0 },
        { type: "mannequin", x: 1.9, y: 0, z: -0.35, rotDeg: -85, scale: 1.0, pose: "sitting" }
      ],
      sequence: [
        { moveId: "back-to-front-reveal", yaw: 0.0, pitch: 0.04, zoomScale: 0.95, duration: 2.6, transition: 0.6 },
        { moveId: "full-body-scan-up", yaw: 0.3, pitch: -0.12, zoomScale: 0.78, duration: 2.6, transition: 0.6 },
        { moveId: "wong-kar-wai-drift", yaw: -0.55, pitch: 0.02, zoomScale: 0.82, duration: 2.4, transition: 0.5 },
        { moveId: "figure-eight-weave", yaw: 0.4, pitch: 0.16, zoomScale: 1.08, duration: 2.6, transition: 0.6 },
        { moveId: "dutch-angle", yaw: -0.3, pitch: -0.06, zoomScale: 0.85, duration: 2.2, transition: 0.5 },
        { moveId: "dronie-pull-rise", yaw: 0.15, pitch: 0.38, zoomScale: 1.8, duration: 2.8, transition: 0.6 }
      ]
    }
  ];

  // Vector math helpers
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
  const norm = (v) => {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  };

  // Build reusable 3D box faces
  function makeBox(cx, cy, cz, sx, sy, sz, baseCol, accentTop = false) {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const v = [
      [cx - hx, cy - hy, cz - hz], [cx + hx, cy - hy, cz - hz],
      [cx + hx, cy + hy, cz - hz], [cx - hx, cy + hy, cz - hz],
      [cx - hx, cy - hy, cz + hz], [cx + hx, cy - hy, cz + hz],
      [cx + hx, cy + hy, cz + hz], [cx - hx, cy + hy, cz + hz]
    ];
    const faces = [
      { idx: [0, 1, 2, 3], n: [0, 0, -1], col: baseCol },
      { idx: [5, 4, 7, 6], n: [0, 0, 1], col: baseCol },
      { idx: [4, 0, 3, 7], n: [-1, 0, 0], col: baseCol },
      { idx: [1, 5, 6, 2], n: [1, 0, 0], col: baseCol },
      { idx: [3, 2, 6, 7], n: [0, 1, 0], col: accentTop ? [226, 248, 85] : baseCol },
      { idx: [4, 5, 1, 0], n: [0, -1, 0], col: baseCol }
    ];
    return faces.map((f) => ({ pts: f.idx.map((i) => v[i]), n: f.n, col: f.col }));
  }

  // Build faceted 3D sphere mesh (for crisp subject head/orb with real directional shading)
  function makeSphere(cx, cy, cz, r, latSegs, lonSegs, baseCol, frontAccent = false) {
    const quads = [];
    for (let i = 0; i < latSegs; i++) {
      const t1 = (i / latSegs) * Math.PI;
      const t2 = ((i + 1) / latSegs) * Math.PI;
      for (let j = 0; j < lonSegs; j++) {
        const p1 = (j / lonSegs) * Math.PI * 2;
        const p2 = ((j + 1) / lonSegs) * Math.PI * 2;
        const pt = (th, ph) => [
          cx + r * Math.sin(th) * Math.sin(ph),
          cy + r * Math.cos(th),
          cz - r * Math.sin(th) * Math.cos(ph)
        ];
        const a = pt(t1, p1), b = pt(t1, p2), c = pt(t2, p2), d = pt(t2, p1);
        const mid = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2];
        const n = norm(sub(mid, [cx, cy, cz]));
        // Front face highlight marker so user ALWAYS sees which side is FRONT!
        const isFront = frontAccent && n[2] < -0.78 && Math.abs(n[1]) < 0.35;
        quads.push({ pts: [a, b, c, d], n, col: isFront ? [226, 248, 85] : baseCol });
      }
    }
    return quads;
  }

  // Build smooth 3D ellipsoid (for sculpted mannequin head, chest, pelvis, joints, hands, feet)
  function makeEllipsoid(cx, cy, cz, rx, ry, rz, latSegs, lonSegs, baseCol) {
    const quads = [];
    for (let i = 0; i < latSegs; i++) {
      const t1 = (i / latSegs) * Math.PI;
      const t2 = ((i + 1) / latSegs) * Math.PI;
      for (let j = 0; j < lonSegs; j++) {
        const p1 = (j / lonSegs) * Math.PI * 2;
        const p2 = ((j + 1) / lonSegs) * Math.PI * 2;
        const pt = (th, ph) => [
          cx + rx * Math.sin(th) * Math.sin(ph),
          cy + ry * Math.cos(th),
          cz - rz * Math.sin(th) * Math.cos(ph)
        ];
        const a = pt(t1, p1), b = pt(t1, p2), c = pt(t2, p2), d = pt(t2, p1);
        const mid = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2];
        const n = norm([(mid[0] - cx) / (rx * rx || 1), (mid[1] - cy) / (ry * ry || 1), (mid[2] - cz) / (rz * rz || 1)]);
        quads.push({ pts: [a, b, c, d], n, col: baseCol });
      }
    }
    return quads;
  }

  // Build tapered 3D cylinder limb connecting any two 3D joints pA -> pB
  function makeTaperedLimb(pA, pB, rA, rB, segs, baseCol, capTop = false, capBot = false) {
    const axis = sub(pB, pA);
    const axisN = norm(axis);
    const ref = Math.abs(axisN[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const u = norm(cross(ref, axisN));
    const v = cross(axisN, u);
    const ring = (center, rad, ang) => {
      const ca = Math.cos(ang) * rad;
      const sa = Math.sin(ang) * rad;
      return [
        center[0] + u[0] * ca + v[0] * sa,
        center[1] + u[1] * ca + v[1] * sa,
        center[2] + u[2] * ca + v[2] * sa
      ];
    };
    const quads = [];
    for (let i = 0; i < segs; i++) {
      const a1 = (i / segs) * Math.PI * 2;
      const a2 = ((i + 1) / segs) * Math.PI * 2;
      const p0 = ring(pA, rA, a1);
      const p1 = ring(pA, rA, a2);
      const p2 = ring(pB, rB, a2);
      const p3 = ring(pB, rB, a1);
      const midA = (a1 + a2) / 2;
      const n = norm([
        u[0] * Math.cos(midA) + v[0] * Math.sin(midA),
        u[1] * Math.cos(midA) + v[1] * Math.sin(midA),
        u[2] * Math.cos(midA) + v[2] * Math.sin(midA)
      ]);
      quads.push({ pts: [p0, p1, p2, p3], n, col: baseCol });
    }
    if (capTop) {
      for (let i = 0; i < segs; i++) {
        const a1 = (i / segs) * Math.PI * 2;
        const a2 = ((i + 1) / segs) * Math.PI * 2;
        const p1 = ring(pB, rB, a1);
        const p2 = ring(pB, rB, a2);
        quads.push({ pts: [pB, p1, p2, pB], n: axisN, col: baseCol });
      }
    }
    if (capBot) {
      const negAxis = [-axisN[0], -axisN[1], -axisN[2]];
      for (let i = 0; i < segs; i++) {
        const a1 = (i / segs) * Math.PI * 2;
        const a2 = ((i + 1) / segs) * Math.PI * 2;
        const p1 = ring(pA, rA, a2);
        const p2 = ring(pA, rA, a1);
        quads.push({ pts: [pA, p1, p2, pA], n: negAxis, col: baseCol });
      }
    }
    return quads;
  }

  // Sculpted full-body articulated 3D studio mannequin (2.22m hero studio scale, cached once for 60fps!)
  function buildMannequinQuads() {
    const ivory = [214, 210, 202];    // Warm matte studio porcelain/wood mannequin body
    const ivorySoft = [196, 192, 184]; // Subtle tonal variation on inner limbs
    const joint = [50, 55, 66];       // Articulated graphite mannequin joints
    const visor = [22, 26, 34];       // Sleek front eye-line visor for instant front/side/back reading
    const lime = [226, 248, 85];      // Signature Acid Lime collar/front cue
    const baseCol = [36, 40, 48];     // Studio turntable disc

    const q = [];
    // Round studio turntable base
    q.push(...makeTaperedLimb([0, 0.0, 0], [0, 0.08, 0], 0.66, 0.62, 16, baseCol, true, false));

    // Legs (natural confident standing stance, feet pointing forward toward -Z)
    for (const side of [-1, 1]) {
      const fz = side < 0 ? -0.04 : 0.02;
      // Foot + ankle joint
      q.push(...makeEllipsoid(side * 0.145, 0.115, fz - 0.055, 0.068, 0.046, 0.155, 5, 8, ivorySoft));
      q.push(...makeEllipsoid(side * 0.145, 0.155, fz + 0.02, 0.052, 0.052, 0.052, 5, 7, joint));
      // Calf
      q.push(...makeTaperedLimb([side * 0.145, 0.16, fz + 0.02], [side * 0.15, 0.61, fz - 0.01], 0.058, 0.084, 9, ivory));
      // Knee ball joint
      q.push(...makeEllipsoid(side * 0.15, 0.635, fz - 0.015, 0.072, 0.072, 0.074, 5, 8, joint));
      // Thigh
      q.push(...makeTaperedLimb([side * 0.15, 0.65, fz - 0.01], [side * 0.135, 1.12, 0.0], 0.082, 0.114, 9, ivory));
      // Hip ball joint
      q.push(...makeEllipsoid(side * 0.135, 1.13, 0.0, 0.078, 0.078, 0.078, 5, 7, joint));
    }

    // Pelvis + Articulated Waist Ring
    q.push(...makeEllipsoid(0, 1.16, 0.0, 0.235, 0.125, 0.145, 6, 12, ivory));
    q.push(...makeEllipsoid(0, 1.29, 0.0, 0.165, 0.055, 0.118, 5, 10, joint));

    // Sculpted V-Taper Athletic Torso & Chest
    q.push(...makeTaperedLimb([0, 1.31, 0.0], [0, 1.69, -0.01], 0.175, 0.255, 12, ivory));
    q.push(...makeEllipsoid(0, 1.59, -0.025, 0.262, 0.165, 0.152, 7, 12, ivory));
    // Signature Acid Lime collarbone / front sternum cue
    q.push(...makeEllipsoid(0, 1.735, -0.015, 0.125, 0.028, 0.105, 5, 10, lime));

    // Articulated Arms (relaxed editorial pose)
    for (const side of [-1, 1]) {
      // Shoulder ball joint
      q.push(...makeEllipsoid(side * 0.315, 1.66, 0.0, 0.078, 0.078, 0.078, 6, 8, joint));
      // Upper arm
      q.push(...makeTaperedLimb([side * 0.32, 1.64, 0.0], [side * 0.37, 1.28, 0.03], 0.07, 0.058, 8, ivory));
      // Elbow ball joint
      q.push(...makeEllipsoid(side * 0.37, 1.26, 0.03, 0.056, 0.056, 0.056, 5, 7, joint));
      // Forearm (natural slight forward angle)
      q.push(...makeTaperedLimb([side * 0.37, 1.24, 0.03], [side * 0.335, 0.93, -0.07], 0.055, 0.042, 8, ivorySoft));
      // Wrist & sculpted hand
      q.push(...makeEllipsoid(side * 0.33, 0.87, -0.085, 0.038, 0.078, 0.055, 5, 8, joint));
    }

    // Neck
    q.push(...makeTaperedLimb([0, 1.74, 0.0], [0, 1.88, -0.01], 0.078, 0.068, 10, ivory));

    // Anatomically Sculpted Head + Jaw + Nose Bridge + Studio Visor Eyeline
    q.push(...makeEllipsoid(0, 2.04, 0.0, 0.132, 0.162, 0.148, 8, 12, ivory));          // Cranium
    q.push(...makeEllipsoid(0, 1.94, -0.028, 0.092, 0.086, 0.104, 6, 10, ivory));      // Jaw / Chin
    q.push(...makeTaperedLimb([0, 2.03, -0.132], [0, 1.97, -0.168], 0.02, 0.028, 6, ivory)); // Nose bridge
    q.push(...makeEllipsoid(0, 2.035, -0.102, 0.106, 0.028, 0.068, 5, 10, visor));     // Sleek front visor eyeline

    return q;
  }

  const SUBJECT_CACHE = {
    human: buildMannequinQuads(),
    product: [
      ...makeBox(0, 0.35, 0, 1.5, 0.7, 1.5, [42, 46, 54], false),
      ...makeBox(0, 1.35, 0, 0.85, 1.25, 0.55, [205, 224, 220], false),
      ...makeBox(0, 1.38, -0.29, 0.52, 0.42, 0.04, [245, 158, 11], false),
      ...makeBox(0, 2.18, 0, 0.36, 0.38, 0.36, [238, 242, 240], true)
    ],
    sphere: [
      ...makeBox(0, 0.2, 0, 1.6, 0.4, 1.6, [38, 42, 50], false),
      ...makeSphere(0, 1.45, 0, 0.92, 10, 14, [186, 198, 195], true)
    ]
  };

  function createStudio3D(canvas, miniCanvas, onStateChange) {
    const ctx = canvas.getContext("2d");
    const mctx = miniCanvas ? miniCanvas.getContext("2d") : null;

    const state = {
      moveId: "orbit-360",
      sequence: [],
      previewSingleMove: false,
      activeSeqIndex: 0,
      editingSeqIndex: -1,
      lightId: "none",
      subjectId: "human",
      expressionId: "none",
      speed: 1.0,
      baseLensMm: 35,
      playing: true,
      lang: "ko",
      poseId: "neutral",
      motionId: "none",
      atmospheres: [],
      customImage: null,
      sceneProps: [],
      selectedPropId: null,
      nextPropUid: 1,
      interactionMode: "camera",
      heroX: 0,
      heroZ: 0,
      heroRotDeg: 0,
      fxTime: 1.2,
      t: 0,
      exportPhaseNorm: null,
      // Manual drag offset (used in standalone single-move mode)
      dragYaw: 0,
      dragPitch: 0,
      dragZoomScale: 1.0,
      dragging: false,
      lastX: 0,
      lastY: 0,
      // Dual Camera A/B Cut Comparison
      dualCam: {
        enabled: false,
        activeSlot: "A", // "A" | "B"
        layout: "side",  // "side" | "wipe"
        wipeRatio: 0.5,
        sync: false,
        otherSlot: null
      }
    };

    function captureActiveCameraSlot() {
      return {
        moveId: state.moveId,
        dragYaw: Number(state.dragYaw) || 0,
        dragPitch: Number(state.dragPitch) || 0,
        dragZoomScale: Number(state.dragZoomScale) || 1.0,
        baseLensMm: Number(state.baseLensMm) || 35,
        speed: Number(state.speed) || 1.0
      };
    }

    function applyCameraSlot(slot) {
      if (!slot) return;
      if (slot.moveId && MOVES.some((m) => m.id === slot.moveId)) state.moveId = slot.moveId;
      state.dragYaw = Number(slot.dragYaw) || 0;
      state.dragPitch = Math.max(-0.95, Math.min(1.38, Number(slot.dragPitch) || 0));
      state.dragZoomScale = Math.max(0.18, Math.min(4.0, Number(slot.dragZoomScale) || 1.0));
      state.baseLensMm = Math.max(14, Math.min(135, Number(slot.baseLensMm) || 35));
      state.speed = Math.max(0.3, Math.min(2.5, Number(slot.speed) || 1.0));
    }

    function switchDualSlotInternal(targetSlot) {
      if (!state.dualCam.enabled) return false;
      const next = targetSlot === "B" ? "B" : "A";
      if (state.dualCam.activeSlot === next) return false;
      const prevActive = captureActiveCameraSlot();
      const incoming = state.dualCam.otherSlot || prevActive;
      state.dualCam.otherSlot = prevActive;
      applyCameraSlot(incoming);
      state.dualCam.activeSlot = next;
      return true;
    }

    function computePoseForSlot(slot, timeSec) {
      const s = slot || captureActiveCameraSlot();
      const prevLens = state.baseLensMm;
      try {
        state.baseLensMm = Math.max(14, Math.min(135, Number(s.baseLensMm) || 35));
        const cycle = 4.6;
        const speedRatio = (Number(s.speed) || 1.0) / Math.max(0.1, Number(state.speed) || 1.0);
        const effTime = timeSec * speedRatio;
        const p = ((effTime % cycle) + cycle) % cycle / cycle;
        const basePose = computeSingleMovePose(s.moveId || "orbit-360", p, p * cycle);
        return applyAngleOffset(basePose, Number(s.dragYaw) || 0, Number(s.dragPitch) || 0, Number(s.dragZoomScale) || 1.0);
      } finally {
        state.baseLensMm = prevLens;
      }
    }

    function getActiveAngleObj() {
      if (state.sequence.length > 0 && state.editingSeqIndex >= 0 && state.sequence[state.editingSeqIndex]) {
        return state.sequence[state.editingSeqIndex];
      }
      return state;
    }

    function readAngle(obj) {
      if (!obj) return { yaw: 0, pitch: 0, zoomScale: 1.0 };
      if ("dragYaw" in obj) return { yaw: obj.dragYaw, pitch: obj.dragPitch, zoomScale: obj.dragZoomScale };
      return { yaw: obj.yaw || 0, pitch: obj.pitch || 0, zoomScale: obj.zoomScale || 1.0 };
    }

    function writeAngleDelta(dyaw, dpitch, zoomScaleSet, zoomScaleMul) {
      const target = getActiveAngleObj();
      const cur = readAngle(target);
      const nextYaw = cur.yaw + dyaw;
      const nextPitch = Math.max(-0.95, Math.min(1.38, cur.pitch + dpitch));
      let nextZoom = cur.zoomScale;
      if (typeof zoomScaleSet === "number") nextZoom = zoomScaleSet;
      else if (typeof zoomScaleMul === "number") nextZoom = cur.zoomScale * zoomScaleMul;
      nextZoom = Math.max(0.18, Math.min(4.0, nextZoom));
      if ("dragYaw" in target) {
        const prevZoom = cur.zoomScale || 1.0;
        target.dragYaw = nextYaw;
        target.dragPitch = nextPitch;
        target.dragZoomScale = nextZoom;
        if (state.dualCam.enabled && state.dualCam.sync && state.dualCam.otherSlot) {
          const os = state.dualCam.otherSlot;
          const zoomRatio = prevZoom > 0 ? (nextZoom / prevZoom) : 1.0;
          os.dragYaw = (Number(os.dragYaw) || 0) + dyaw;
          os.dragPitch = Math.max(-0.95, Math.min(1.38, (Number(os.dragPitch) || 0) + dpitch));
          os.dragZoomScale = Math.max(0.18, Math.min(4.0, (Number(os.dragZoomScale) || 1.0) * zoomRatio));
        }
      } else {
        target.yaw = nextYaw;
        target.pitch = nextPitch;
        target.zoomScale = nextZoom;
      }
    }

    // Describe any camera angle offset into Korean badge, short tag, & English director prompt
    function describeAngleOffset(yaw, pitch, zoomScale) {
      const hasCustom = Math.abs(yaw) > 0.06 || Math.abs(pitch) > 0.06 || Math.abs(zoomScale - 1) > 0.08;
      if (!hasCustom) return null;

      let yawDeg = ((yaw * 180) / Math.PI) % 360;
      if (yawDeg > 180) yawDeg -= 360;
      if (yawDeg < -180) yawDeg += 360;
      const absYaw = Math.abs(yawDeg);
      const pitchDeg = Math.round((pitch * 180) / Math.PI);

      let sideKo = "정면";
      let sideShort = "정면";
      let sideEn = "directly from the front";
      let sidePrefix = "front";
      if (absYaw <= 18) {
        sideKo = "정면";
        sideShort = "정면";
        sideEn = "directly from the front";
        sidePrefix = "front";
      } else if (absYaw <= 68) {
        sideKo = yawDeg > 0 ? `우측 ${Math.round(absYaw)}° 대각선` : `좌측 ${Math.round(absYaw)}° 대각선`;
        sideShort = yawDeg > 0 ? `우${Math.round(absYaw)}°` : `좌${Math.round(absYaw)}°`;
        sideEn = yawDeg > 0 ? "from the front-right three-quarter side" : "from the front-left three-quarter side";
        sidePrefix = yawDeg > 0 ? "front-right three-quarter" : "front-left three-quarter";
      } else if (absYaw <= 115) {
        sideKo = yawDeg > 0 ? "우측 정측면" : "좌측 정측면";
        sideShort = yawDeg > 0 ? "우측면" : "좌측면";
        sideEn = yawDeg > 0 ? "from the right side profile" : "from the left side profile";
        sidePrefix = yawDeg > 0 ? "right-profile" : "left-profile";
      } else if (absYaw <= 158) {
        sideKo = yawDeg > 0 ? "우측 등 뒤 대각선" : "좌측 등 뒤 대각선";
        sideShort = yawDeg > 0 ? "우후면" : "좌후면";
        sideEn = yawDeg > 0 ? "from the rear-right over-the-shoulder side" : "from the rear-left over-the-shoulder side";
        sidePrefix = yawDeg > 0 ? "rear-right" : "rear-left";
      } else {
        sideKo = "정후면(등 뒤)";
        sideShort = "등뒤";
        sideEn = "directly from behind the subject";
        sidePrefix = "rear-view";
      }

      let elevKo = "눈높이";
      let elevShort = "";
      let elevEn = "at eye level";
      let elevPrefix = "eye-level";
      if (pitchDeg >= 65) {
        elevKo = `머리 위 ${pitchDeg}° 수직 탑다운`;
        elevShort = "탑다운";
        elevEn = `from a steep ${pitchDeg}-degree overhead bird's-eye top-down angle looking down`;
        elevPrefix = "overhead top-down";
      } else if (pitchDeg >= 16) {
        elevKo = `위쪽 ${pitchDeg}° 하이앵글(부감)`;
        elevShort = "하이";
        elevEn = `from an elevated ${pitchDeg}-degree high-angle position looking diagonally down`;
        elevPrefix = "high-angle";
      } else if (pitchDeg <= -32) {
        elevKo = `바닥 아래 ${Math.abs(pitchDeg)}° 극로우(앙각)`;
        elevShort = "극로우";
        elevEn = `from a dramatic ${Math.abs(pitchDeg)}-degree worm's-eye low angle looking sharply upward`;
        elevPrefix = "extreme low-angle";
      } else if (pitchDeg <= -12) {
        elevKo = `아래쪽 ${Math.abs(pitchDeg)}° 로우앵글`;
        elevShort = "로우";
        elevEn = `from a ${Math.abs(pitchDeg)}-degree low-angle position looking upward`;
        elevPrefix = "low-angle";
      }

      let distKo = "";
      let distShort = "";
      let distEn = "";
      if (zoomScale < 0.78) {
        distKo = " · 근접 클로즈업 거리";
        distShort = "근접";
        distEn = " Starting from a tight close-up distance.";
      } else if (zoomScale > 1.25) {
        distKo = " · 원거리 와이드 거리";
        distShort = "와이드";
        distEn = " Starting from a wide establishing distance.";
      }

      const shortTag = [sideShort !== "정면" ? sideShort : "", elevShort, distShort].filter(Boolean).join("·") || "정면";

      const i18nCa = window.CINEPROMPT_I18N?.UI?.[state.lang]?.customAngle;
      let localizedBadge = `사용자 지정 구도 · ${elevKo} · ${sideKo}${distKo}`;
      if (i18nCa && state.lang !== "ko") {
        const eIdx = pitchDeg >= 65 ? 0 : pitchDeg >= 16 ? 1 : pitchDeg <= -32 ? 3 : pitchDeg <= -12 ? 4 : 2;
        const aIdx = absYaw <= 18 ? 0 : absYaw <= 68 ? (yawDeg > 0 ? 1 : 3) : absYaw <= 115 ? (yawDeg > 0 ? 2 : 4) : 5;
        const dIdx = zoomScale < 0.68 ? 0 : zoomScale < 0.78 ? 1 : zoomScale > 1.25 ? 2 : 3;
        localizedBadge = i18nCa.badge(i18nCa.elev[eIdx], i18nCa.az[aIdx], i18nCa.dist[dIdx]);
      }

      return {
        ko: localizedBadge,
        shortTag,
        prefixEn: `${elevPrefix} ${sidePrefix}`.trim(),
        angleSentence: `Camera Angle: positioned ${elevEn} ${sideEn} relative to the subject.${distEn}`
      };
    }

    function describeCustomAngle() {
      const a = readAngle(getActiveAngleObj());
      return describeAngleOffset(a.yaw, a.pitch, a.zoomScale);
    }

    // Offscreen pre-rendered glow sprites (eliminates per-frame createRadialGradient overhead on mobile)
    function makeGlowSprite(size, stops) {
      const c = document.createElement("canvas");
      c.width = size;
      c.height = size;
      const g = c.getContext("2d");
      const r = size / 2;
      const gr = g.createRadialGradient(r, r, 0.5, r, r, r);
      for (const [offset, color] of stops) gr.addColorStop(offset, color);
      g.fillStyle = gr;
      g.fillRect(0, 0, size, size);
      return c;
    }

    const SPRITES = {
      snow: makeGlowSprite(48, [[0, "rgba(255,255,255,0.95)"], [0.5, "rgba(232,244,255,0.5)"], [1, "rgba(232,244,255,0)"]]),
      ember: makeGlowSprite(48, [[0, "rgba(255,248,200,0.96)"], [0.42, "rgba(255,125,24,0.84)"], [1, "rgba(255,60,0,0)"]]),
      bokehCyan: makeGlowSprite(64, [[0, "rgba(56,232,255,0.34)"], [1, "rgba(56,232,255,0)"]]),
      bokehPink: makeGlowSprite(64, [[0, "rgba(244,114,182,0.32)"], [1, "rgba(244,114,182,0)"]])
    };

    // Build subject geometry cache (zero per-frame mesh allocation!)
    function getSubjectQuads() {
      if (state.subjectId === "custom" && state.customImage) {
        return [
          ...makeBox(0, 0.16, 0, 2.0, 0.32, 0.85, [34, 38, 46], false)
        ];
      }
      return SUBJECT_CACHE[state.subjectId] || SUBJECT_CACHE.human;
    }

    function lensToFovDeg(mm) {
      // 35mm full-frame vertical FOV approximation
      return (2 * Math.atan(24 / (2 * mm)) * 180) / Math.PI;
    }

    // Compute exact 3D camera pose (pos, target, roll, fovDeg, blur) for a single move at phase p (0..1)
    function computeSingleMovePose(moveId, p, timeSec, oneWay = false) {
      const wave = oneWay
        ? (0.5 - 0.5 * Math.cos(p * Math.PI)) // smooth 0 -> 1 for continuous long-take cuts
        : (0.5 - 0.5 * Math.cos(p * Math.PI * 2)); // smooth 0 -> 1 -> 0 for single-move loop
      const baseFov = lensToFovDeg(state.baseLensMm);

      let pos = [0, 1.65, -5.2];
      let target = [0, 1.5, 0];
      let roll = 0;
      let fov = baseFov;
      let motionBlur = 0;

      switch (moveId) {
        case "dolly-push-in":
          pos = [0, 1.68, -6.2 + wave * 3.8];
          target = [0, 1.62, 0];
          break;
        case "dolly-pull-back":
          pos = [0, 1.65, -2.5 - wave * 5.0];
          target = [0, 1.55, 0];
          break;
        case "slow-zoom-in":
          pos = [0, 1.68, -5.4];
          target = [0, 1.62, 0];
          fov = lensToFovDeg(Math.max(14, state.baseLensMm * 0.8) + wave * 74);
          break;
        case "slow-zoom-out":
          pos = [0, 1.68, -5.4];
          target = [0, 1.62, 0];
          fov = lensToFovDeg(Math.max(14, state.baseLensMm * 0.8) + (1 - wave) * 74);
          break;
        case "crash-zoom": {
          const snap = p < 0.22 ? Math.pow(p / 0.22, 3) : p < 0.72 ? 1 : 1 - (p - 0.72) / 0.28;
          pos = [0, 1.68, -5.6];
          target = [0, 1.68, 0];
          fov = lensToFovDeg(22 + snap * 98);
          break;
        }
        case "dolly-zoom": {
          // TRUE physical Vertigo effect: distance * tan(fov/2) = constant!
          const dist = 2.6 + wave * 6.4; // 2.6 -> 9.0
          const halfH = 1.42;
          fov = (2 * Math.atan(halfH / dist) * 180) / Math.PI;
          pos = [0, 1.66, -dist];
          target = [0, 1.62, 0];
          break;
        }
        case "orbit-360": {
          const ang = p * Math.PI * 2;
          const r = 5.0;
          pos = [Math.sin(ang) * r, 1.72, -Math.cos(ang) * r];
          target = [0, 1.48, 0];
          break;
        }
        case "arc-180": {
          const ang = -Math.PI / 2 + wave * Math.PI;
          const r = 4.8;
          pos = [Math.sin(ang) * r, 1.7, -Math.cos(ang) * r];
          target = [0, 1.52, 0];
          break;
        }
        case "side-track":
          pos = [-3.6 + wave * 7.2, 1.68, -4.9];
          target = [-1.4 + wave * 2.8, 1.5, 0];
          break;
        case "crane-up":
          pos = [0, 1.4 + wave * 5.8, -4.8 - wave * 1.4];
          target = [0, 1.5 - wave * 0.4, 0];
          break;
        case "crane-down":
          pos = [0, 7.0 - wave * 5.5, -6.2 + wave * 1.8];
          target = [0, 1.1 + wave * 0.5, 0];
          break;
        case "birds-eye": {
          const ang = p * Math.PI * 2;
          // Directly overhead 90-degree vertical top-down!
          pos = [Math.sin(ang) * 0.35, 6.8, -Math.cos(ang) * 0.35];
          target = [0, 0.8, 0];
          roll = ang;
          break;
        }
        case "high-angle":
          pos = [Math.sin(wave * 0.6 - 0.3) * 1.2, 4.7, -4.6];
          target = [0, 1.15, 0];
          break;
        case "worms-eye":
          pos = [0, 0.22, -3.5 - wave * 0.8];
          target = [0, 2.35, 0];
          fov = lensToFovDeg(22);
          break;
        case "pan-horiz": {
          const yaw = -0.62 + wave * 1.24;
          pos = [0, 1.68, -5.2];
          target = [Math.sin(yaw) * 5.2, 1.55, -5.2 + Math.cos(yaw) * 5.2];
          break;
        }
        case "whip-pan": {
          let yaw = -0.7;
          if (p < 0.14) {
            const k = p / 0.14;
            yaw = -0.7 + k * 1.4;
            motionBlur = Math.sin(k * Math.PI) * 1;
          } else if (p < 0.55) {
            yaw = 0.7;
          } else if (p < 0.69) {
            const k = (p - 0.55) / 0.14;
            yaw = 0.7 - k * 1.4;
            motionBlur = Math.sin(k * Math.PI) * 1;
          }
          pos = [0, 1.68, -5.0];
          target = [Math.sin(yaw) * 5.0, 1.55, -5.0 + Math.cos(yaw) * 5.0];
          break;
        }
        case "tilt-up":
          pos = [0, 1.45, -4.4];
          target = [0, 0.25 + wave * 2.55, 0];
          break;
        case "tilt-down":
          pos = [0, 1.65, -4.4];
          target = [0, 2.9 - wave * 2.55, 0];
          break;
        case "dutch-angle":
          pos = [0, 1.65, -5.0 + wave * 1.4];
          target = [0, 1.55, 0];
          roll = 0.35; // ~20 deg canted
          break;
        case "barrel-roll":
          pos = [0, 1.65, -5.2 + wave * 1.2];
          target = [0, 1.5, 0];
          roll = p * Math.PI * 2;
          break;
        case "fpv-dive": {
          const k = p;
          pos = [Math.sin(k * Math.PI) * 2.4, 7.2 - k * 5.6, -8.5 + k * 5.6];
          target = [0, 1.35, 0.6];
          roll = Math.sin(k * Math.PI * 2) * 0.38;
          fov = lensToFovDeg(18);
          break;
        }
        case "handheld":
          pos = [
            Math.sin(timeSec * 3.1) * 0.14 + Math.cos(timeSec * 5.7) * 0.05,
            1.65 + Math.sin(timeSec * 4.3) * 0.08,
            -4.4 + Math.cos(timeSec * 2.1) * 0.15
          ];
          target = [Math.cos(timeSec * 2.7) * 0.08, 1.58 + Math.sin(timeSec * 3.6) * 0.05, 0];
          roll = Math.sin(timeSec * 2.4) * 0.035;
          break;
        case "bullet-time": {
          const ang = -Math.PI * 0.45 + p * Math.PI * 1.3;
          const r = 4.2;
          pos = [Math.sin(ang) * r, 1.62 + Math.sin(p * Math.PI) * 0.35, -Math.cos(ang) * r];
          target = [0, 1.5, 0];
          break;
        }
        case "battlefield-sweep": {
          // Sweep smoothly across the entire wide scene from far-left to far-right in one unbroken wide take
          const xPos = -8.4 + p * 16.8;
          const yPos = 2.55 - Math.sin(p * Math.PI) * 0.85;
          const zPos = -6.8 + Math.sin(p * Math.PI) * 2.1;
          pos = [xPos, yPos, zPos];
          target = [xPos * 0.38, 1.45, 2.2];
          roll = Math.cos(p * Math.PI) * 0.04;
          fov = lensToFovDeg(Math.min(state.baseLensMm, 24));
          break;
        }
        case "battlefield-charge": {
          // Charge forward straight through the wide battlefield past foreground obstacles
          const zPos = -9.6 + p * 11.4;
          const sway = Math.sin(p * Math.PI * 3) * 0.55;
          pos = [sway, 1.58 + Math.sin(p * Math.PI * 6) * 0.09, zPos];
          target = [sway * 0.3, 1.52, zPos + 4.8];
          roll = Math.cos(p * Math.PI * 3) * 0.045;
          fov = lensToFovDeg(Math.min(state.baseLensMm, 24));
          break;
        }
        case "epic-aerial-sweep": {
          // High-altitude diagonal helicopter sweep over the entire battlefield scale
          const xPos = -8.0 + p * 16.0;
          const yPos = 6.8 - p * 3.1;
          const zPos = -8.2 + p * 4.2;
          pos = [xPos, yPos, zPos];
          target = [xPos * 0.25, 1.1, 1.8];
          roll = -0.05 + p * 0.08;
          fov = lensToFovDeg(Math.min(state.baseLensMm, 22));
          break;
        }
        case "battlefield-oner-arc": {
          // Grand wide-radius rising/dipping heroic one-take arc
          const ang = -Math.PI * 0.65 + p * Math.PI * 1.3;
          const r = 7.4;
          pos = [Math.sin(ang) * r, 1.55 + Math.sin(p * Math.PI) * 2.1, -Math.cos(ang) * r];
          target = [0, 1.5, 0.5];
          fov = lensToFovDeg(Math.min(state.baseLensMm, 24));
          break;
        }
        case "rear-follow":
          pos = [Math.sin(timeSec * 2.2) * 0.12, 1.66 + Math.sin(timeSec * 4.4) * 0.05, 5.4 - wave * 2.0];
          target = [0, 1.52, -1.5];
          break;
        case "front-lead":
          pos = [Math.sin(timeSec * 2.0) * 0.1, 1.65 + Math.sin(timeSec * 4.0) * 0.04, -3.2 - wave * 2.4];
          target = [0, 1.58, 0];
          break;
        case "low-chase":
          pos = [Math.sin(p * Math.PI * 2) * 0.35, 0.36, -7.2 + p * 4.8];
          target = [0, 1.45, 0.5];
          fov = lensToFovDeg(Math.min(state.baseLensMm, 24));
          break;
        case "creep-in":
          pos = [0, 1.68, -5.0 + p * 1.6];
          target = [0, 1.68, 0];
          break;
        case "crash-zoom-out": {
          const snap = p < 0.22 ? 1 - Math.pow(p / 0.22, 3) : p < 0.72 ? 0 : (p - 0.72) / 0.28;
          pos = [0, 1.68, -5.4];
          target = [0, 1.65, 0];
          fov = lensToFovDeg(20 + snap * 96);
          break;
        }
        case "rack-focus":
          pos = [1.8, 1.62, -5.6];
          target = [0, 1.55, 0];
          fov = lensToFovDeg(85);
          break;
        case "telephoto-compress":
          pos = [Math.sin(wave * Math.PI) * 0.5, 1.68, -11.5];
          target = [0, 1.6, 0];
          fov = lensToFovDeg(135);
          break;
        case "low-orbit": {
          const ang = p * Math.PI * 2;
          const r = 4.5;
          pos = [Math.sin(ang) * r, 0.55, -Math.cos(ang) * r];
          target = [0, 1.85, 0];
          fov = lensToFovDeg(Math.min(state.baseLensMm, 28));
          break;
        }
        case "high-orbit": {
          const ang = p * Math.PI * 2;
          const r = 5.2;
          pos = [Math.sin(ang) * r, 4.5, -Math.cos(ang) * r];
          target = [0, 1.3, 0];
          break;
        }
        case "spiral-rise-orbit": {
          const ang = p * Math.PI * 2.5;
          const r = 4.4 + p * 2.2;
          pos = [Math.sin(ang) * r, 1.2 + p * 5.6, -Math.cos(ang) * r];
          target = [0, 1.4, 0];
          break;
        }
        case "foreground-parallax":
          pos = [-5.8 + wave * 3.2, 1.68, -6.4];
          target = [0, 1.55, 0];
          break;
        case "pedestal-up": {
          const yL = 0.55 + wave * 2.4;
          pos = [0, yL, -4.8];
          target = [0, yL, 0];
          break;
        }
        case "pedestal-down": {
          const yL = 2.95 - wave * 2.4;
          pos = [0, yL, -4.8];
          target = [0, yL, 0];
          break;
        }
        case "jib-arc-up": {
          const a = wave * Math.PI * 0.55;
          pos = [-4.2 * Math.cos(a), 0.7 + 4.8 * Math.sin(a), -4.8];
          target = [0, 1.5, 0];
          break;
        }
        case "gods-eye-ascent":
          pos = [0.05, 3.6 + wave * 7.2, -0.25];
          target = [0, 0.8, 0];
          break;
        case "pan-follow-pass": {
          const yaw = -0.85 + p * 1.7;
          pos = [0, 1.65, -5.6];
          target = [Math.sin(yaw) * 5.6, 1.55, -5.6 + Math.cos(yaw) * 5.6];
          break;
        }
        case "whip-tilt-up": {
          let ty = 0.2;
          if (p < 0.14) {
            const k = p / 0.14;
            ty = 0.2 + k * 3.6;
            motionBlur = Math.sin(k * Math.PI) * 0.9;
          } else if (p < 0.55) {
            ty = 3.8;
          } else if (p < 0.69) {
            const k = (p - 0.55) / 0.14;
            ty = 3.8 - k * 3.6;
            motionBlur = Math.sin(k * Math.PI) * 0.9;
          }
          pos = [0, 1.5, -4.4];
          target = [0, ty, 0];
          break;
        }
        case "snorricam":
          pos = [Math.sin(timeSec * 6.5) * 0.08, 1.68 + Math.cos(timeSec * 8.2) * 0.06, -2.5];
          target = [0, 1.68, 0];
          roll = Math.sin(timeSec * 5.4) * 0.09;
          fov = lensToFovDeg(24);
          break;
        case "first-person-pov":
          pos = [Math.sin(timeSec * 2.1) * 0.18, 1.72 + Math.abs(Math.sin(timeSec * 4.2)) * 0.09, -6.5 + wave * 3.4];
          target = [Math.sin(timeSec * 1.4) * 1.1, 1.62, 1.5];
          fov = lensToFovDeg(26);
          break;
        case "speed-ramp": {
          // Fast rush -> slow pause in middle -> fast finish
          const eased = p < 0.3 ? (p / 0.3) * 0.46 : p < 0.7 ? 0.46 + ((p - 0.3) / 0.4) * 0.08 : 0.54 + ((p - 0.7) / 0.3) * 0.46;
          pos = [Math.sin(eased * Math.PI) * 1.6, 1.65, -7.8 + eased * 5.2];
          target = [0, 1.6, 0];
          break;
        }
        case "corridor-oner":
          pos = [Math.sin(p * Math.PI * 2) * 0.45, 1.62, -9.2 + p * 7.0];
          target = [0, 1.55, 4.0];
          fov = lensToFovDeg(Math.min(state.baseLensMm, 26));
          break;
        case "flythrough-pass": {
          const zPos = -8.6 + p * 16.5;
          pos = [Math.sin(p * Math.PI) * 1.9, 2.2 - Math.sin(p * Math.PI) * 0.5, zPos];
          target = [0, 1.5, zPos + 4.5];
          roll = Math.sin(p * Math.PI * 2) * 0.14;
          fov = lensToFovDeg(Math.min(state.baseLensMm, 20));
          break;
        }
        case "static-locked":
          pos = [0, 1.66, -5.0];
          target = [0, 1.56, 0];
          break;
        case "diagonal-push-in": {
          const d = 6.8 - wave * 3.8;
          pos = [d * 0.707, 1.65, -d * 0.707];
          target = [0, 1.62, 0];
          break;
        }
        case "diagonal-pull-out": {
          const d = 3.0 + wave * 4.2;
          pos = [-d * 0.707, 1.72, -d * 0.707];
          target = [0, 1.55, 0];
          break;
        }
        case "eye-extreme-push":
          pos = [0, 1.76, -5.2 + wave * 3.65];
          target = [0, 1.77, -0.45];
          fov = lensToFovDeg(Math.max(state.baseLensMm, 55));
          break;
        case "zigzag-chase":
          pos = [Math.sin(p * Math.PI * 6) * 2.1, 0.78, -9.2 + p * 6.4];
          target = [0, 1.5, 0.5];
          roll = -Math.cos(p * Math.PI * 6) * 0.14;
          fov = lensToFovDeg(Math.min(state.baseLensMm, 24));
          break;
        case "reverse-dolly-zoom": {
          const zDist = 7.4 - wave * 4.6;
          pos = [0, 1.66, -zDist];
          target = [0, 1.62, 0];
          fov = 2 * Math.atan(2.15 / zDist) * (180 / Math.PI);
          break;
        }
        case "breathing-zoom":
          pos = [0, 1.66, -4.6];
          target = [0, 1.64, 0];
          fov = lensToFovDeg(38 + Math.sin(timeSec * 2.2) * 11);
          break;
        case "snap-step-zoom": {
          const step = p < 0.33 ? 28 : p < 0.66 ? 55 : 105;
          pos = [0, 1.66, -5.4];
          target = [0, 1.66, 0];
          fov = lensToFovDeg(step);
          break;
        }
        case "side-to-front-90": {
          const ang = (1 - wave) * (Math.PI / 2);
          pos = [Math.sin(ang) * 4.6, 1.66, -Math.cos(ang) * 4.6];
          target = [0, 1.6, 0];
          break;
        }
        case "front-to-back-180": {
          const ang = wave * Math.PI;
          pos = [Math.sin(ang) * 4.7, 1.68, -Math.cos(ang) * 4.7];
          target = [0, 1.6, 0];
          break;
        }
        case "figure-eight-weave": {
          const th = p * Math.PI * 2;
          pos = [Math.sin(th) * 4.8, 1.7 + Math.sin(th * 2) * 0.9, -4.6 + Math.sin(th * 2) * 2.4];
          target = [0, 1.58, 0];
          break;
        }
        case "low-to-high-crane-arc": {
          const el = -0.22 + wave * 1.45;
          const r = 5.2;
          pos = [0, Math.max(0.32, 1.5 + Math.sin(el) * r), -Math.cos(el) * r];
          target = [0, 1.45, 0];
          break;
        }
        case "diagonal-pan-tilt":
          pos = [0, 1.55, -5.2];
          target = [-2.6 + wave * 5.2, 0.3 + wave * 2.8, 0];
          break;
        case "pendulum-arc-pan": {
          const sw = Math.sin(timeSec * 1.5);
          pos = [sw * 3.8, 1.2 + Math.abs(sw) * 1.1, -4.8];
          target = [0, 1.58, 0];
          roll = -sw * 0.08;
          break;
        }
        case "shot-reverse-whip": {
          let yaw = 0;
          if (p < 0.14) {
            const k = p / 0.14;
            yaw = k * Math.PI;
            motionBlur = Math.sin(k * Math.PI) * 0.95;
          } else if (p < 0.55) {
            yaw = Math.PI;
          } else if (p < 0.69) {
            const k = (p - 0.55) / 0.14;
            yaw = Math.PI * (1 - k);
            motionBlur = Math.sin(k * Math.PI) * 0.95;
          }
          pos = [0, 1.65, -3.2];
          target = [Math.sin(yaw) * 4.0, 1.62, -3.2 + Math.cos(yaw) * 4.0];
          break;
        }
        case "horizon-scan-360": {
          const yaw = p * Math.PI * 2;
          pos = [0, 1.72, -3.4];
          target = [Math.sin(yaw) * 5.0, 1.72, -3.4 + Math.cos(yaw) * 5.0];
          break;
        }
        case "impact-recoil-shake": {
          const burst = p < 0.35 ? Math.exp(-p * 8.5) : 0;
          pos = [
            Math.sin(timeSec * 48) * 0.24 * burst,
            1.65 + Math.cos(timeSec * 55) * 0.2 * burst,
            -3.6 - burst * 1.8
          ];
          target = [0, 1.6, 0];
          roll = Math.sin(timeSec * 42) * 0.16 * burst;
          break;
        }
        case "battlefield-retreat-lead":
          pos = [Math.sin(p * Math.PI * 2) * 0.9, 1.15, -2.8 - p * 8.2];
          target = [0, 1.65, 2.0];
          fov = lensToFovDeg(Math.min(state.baseLensMm, 22));
          break;
        case "sky-to-ground-plunge-oner": {
          const k = p;
          pos = [-3.0 * (1 - k), 9.2 * Math.pow(1 - k, 1.5) + 1.55, -8.5 + k * 5.2];
          target = [0, 1.55, 0];
          fov = lensToFovDeg(Math.min(state.baseLensMm, 24));
          break;
        }
        case "city-wall-glide-oner":
          pos = [-10.5 + p * 21.0, 3.8, -7.8];
          target = [-5.0 + p * 10.0, 2.4, 6.0];
          fov = lensToFovDeg(Math.min(state.baseLensMm, 24));
          break;
        case "war-trench-weave-oner":
          pos = [Math.sin(p * Math.PI * 4) * 1.25, 0.95 + Math.abs(Math.sin(timeSec * 5)) * 0.08, -9.0 + p * 7.2];
          target = [Math.sin(p * Math.PI * 4 + 0.6) * 0.8, 1.35, 3.0];
          roll = Math.sin(p * Math.PI * 4) * 0.07;
          fov = lensToFovDeg(Math.min(state.baseLensMm, 22));
          break;
        case "kubrick-one-point":
          pos = [0, 1.62, -9.2 + wave * 6.2];
          target = [0, 1.62, 10.0];
          fov = lensToFovDeg(24);
          break;
        case "wes-anderson-snap": {
          const snap = p < 0.25 ? -4.2 : p < 0.5 ? 0 : p < 0.75 ? 4.2 : 0;
          pos = [snap, 1.65, -5.6];
          target = [snap, 1.65, 0];
          fov = lensToFovDeg(40);
          break;
        }
        case "michael-bay-hero": {
          const ang = p * Math.PI * 2;
          const r = 3.8;
          pos = [Math.sin(ang) * r, 0.48 + wave * 0.55, -Math.cos(ang) * r];
          target = [0, 1.88, 0];
          fov = lensToFovDeg(22);
          break;
        }
        case "tarantino-trunk":
          pos = [Math.sin(timeSec * 0.9) * 0.18, 0.22, -2.35];
          target = [0, 2.05, -0.1];
          fov = lensToFovDeg(20);
          break;
        case "spielberg-oner": {
          if (p < 0.35) {
            const k = p / 0.35;
            pos = [0, 1.66, -6.8 + k * 3.6];
          } else if (p < 0.7) {
            const k = (p - 0.35) / 0.35;
            const ang = k * (Math.PI * 0.52);
            pos = [Math.sin(ang) * 3.2, 1.66, -Math.cos(ang) * 3.2];
          } else {
            const k = (p - 0.7) / 0.3;
            pos = [3.2 + k * 3.8, 1.66 + k * 1.4, -0.2 - k * 2.5];
          }
          target = [0, 1.6, 0];
          break;
        }
        case "hitchcock-spiral-drop":
          pos = [0.15, 8.6 - wave * 5.2, -0.25];
          target = [0, 1.2, 0];
          roll = p * Math.PI * 4;
          break;
        case "nolan-imax-roll":
          pos = [0, 1.65, -7.8 + wave * 4.5];
          target = [0, 1.65, 2.0];
          roll = wave * Math.PI * 0.5;
          fov = lensToFovDeg(24);
          break;
        case "villeneuve-monolith":
          pos = [-2.2 + wave * 4.4, 4.4 + wave * 0.9, -10.8];
          target = [0, 1.5, 0];
          fov = lensToFovDeg(26);
          break;
        case "fincher-mechanical":
          pos = [-3.2 + wave * 6.4, 1.62, -4.6 + Math.abs(wave - 0.5) * 1.2];
          target = [0, 1.62, 0];
          fov = lensToFovDeg(42);
          break;
        case "wong-kar-wai-drift":
          pos = [Math.sin(timeSec * 1.1) * 0.85 + 0.5, 1.64 + Math.cos(timeSec * 0.9) * 0.14, -2.85 + Math.sin(timeSec * 0.7) * 0.35];
          target = [-0.25, 1.66, 0];
          roll = Math.sin(timeSec * 0.8) * 0.08;
          fov = lensToFovDeg(28);
          break;
        case "dronie-pull-rise":
          pos = [wave * 2.2, 1.65 + wave * 5.4, -2.9 - wave * 6.4];
          target = [0, 1.5, 0];
          fov = lensToFovDeg(Math.min(state.baseLensMm, 26));
          break;
        case "drone-rocket-up":
          pos = [0.05, 2.6 + p * 8.5, -0.18];
          target = [0, 1.0, 0];
          fov = lensToFovDeg(24);
          break;
        case "drone-helix-down": {
          const ang = p * Math.PI * 2.5;
          const r = 7.4 - p * 4.2;
          pos = [Math.sin(ang) * r, 7.0 - p * 5.2, -Math.cos(ang) * r];
          target = [0, 1.5, 0];
          break;
        }
        case "drone-boomerang": {
          const th = p * Math.PI * 2;
          pos = [Math.sin(th) * 5.6, 1.8 + (1 - Math.cos(th)) * 2.2, -3.6 - (1 - Math.cos(th)) * 3.4];
          target = [0, 1.55, 0];
          break;
        }
        case "low-surface-skim":
          pos = [-8.5 + p * 17.0, 0.28, -2.6];
          target = [-2.0 + p * 6.0, 0.9, 1.5];
          fov = lensToFovDeg(20);
          break;
        case "crest-peek-reveal":
          pos = [0, 0.55 + wave * 3.6, -6.4 + wave * 2.2];
          target = [0, 1.55, 2.0];
          break;
        case "doorway-push-through":
          pos = [0, 1.64, -8.2 + wave * 5.4];
          target = [0, 1.6, 0.5];
          fov = lensToFovDeg(28);
          break;
        case "pillar-slalom-weave": {
          const z = -9.0 + p * 15.0;
          pos = [Math.sin(p * Math.PI * 3) * 3.2, 1.85, z];
          target = [Math.sin(p * Math.PI * 3 + 0.5) * 1.5, 1.55, z + 4.0];
          roll = -Math.cos(p * Math.PI * 3) * 0.24;
          fov = lensToFovDeg(22);
          break;
        }
        case "corkscrew-dive":
          pos = [Math.sin(p * Math.PI * 2) * 1.4, 5.8 - p * 4.0, -8.6 + p * 6.0];
          target = [0, 1.55, 0];
          roll = p * Math.PI * 4;
          fov = lensToFovDeg(22);
          break;
        case "freefall-plunge":
          pos = [0.06, 10.5 - p * 8.2, -0.35];
          target = [0, 1.2, 0];
          fov = lensToFovDeg(22);
          break;
        case "ots-dialogue":
          pos = [-1.65 + Math.sin(timeSec * 0.9) * 0.08, 1.68 + Math.cos(timeSec * 1.1) * 0.04, -3.5];
          target = [0.35, 1.66, 0];
          fov = lensToFovDeg(55);
          break;
        case "back-to-front-reveal": {
          const ang = Math.PI - wave * Math.PI;
          pos = [Math.sin(ang) * 4.6, 1.68, -Math.cos(ang) * 4.6];
          target = [0, 1.6, 0];
          break;
        }
        case "full-body-scan-up": {
          const yScan = 0.35 + wave * 1.65;
          pos = [0, yScan, -3.0];
          target = [0, yScan, 0];
          fov = lensToFovDeg(50);
          break;
        }
        case "product-turntable-360": {
          const ang = p * Math.PI * 2;
          const r = 4.2;
          pos = [Math.sin(ang) * r, 1.48, -Math.cos(ang) * r];
          target = [0, 1.38, 0];
          fov = lensToFovDeg(Math.max(state.baseLensMm, 75));
          break;
        }
        case "macro-edge-sweep":
          pos = [-0.95 + wave * 1.9, 1.72, -1.85];
          target = [0, 1.62, 0];
          fov = lensToFovDeg(85);
          break;
        case "flatlay-slow-push":
          pos = [0.02, 5.8 - wave * 2.8, -0.08];
          target = [0, 0.9, 0];
          break;
        case "zero-gravity-drift":
          pos = [Math.sin(timeSec * 0.7) * 2.2, 1.8 + Math.cos(timeSec * 0.55) * 0.85, -4.6 + Math.sin(timeSec * 0.45) * 1.1];
          target = [0, 1.58, 0];
          roll = Math.sin(timeSec * 0.5) * 0.28;
          break;
        case "boat-wave-roll":
          pos = [Math.sin(timeSec * 1.3) * 0.55, 1.65 + Math.sin(timeSec * 1.9) * 0.35, -4.8];
          target = [0, 1.55, 0];
          roll = Math.sin(timeSec * 1.3 + 0.5) * 0.18;
          break;
        case "corner-peek-reveal":
          pos = [-4.6 + wave * 2.6, 1.64, -5.0];
          target = [0, 1.62, 0];
          fov = lensToFovDeg(45);
          break;
        case "upside-down-flip":
          pos = [0, 1.66, -5.6 + wave * 1.8];
          target = [0, 1.6, 0];
          roll = wave * Math.PI;
          break;
      }

      return { pos, target, roll, fov, motionBlur };
    }

    function lerpVec3(a, b, t) {
      return [
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
      ];
    }

    function blendCameraPose(a, b, alpha) {
      const k = 0.5 - 0.5 * Math.cos(Math.max(0, Math.min(1, alpha)) * Math.PI);
      return {
        pos: lerpVec3(a.pos, b.pos, k),
        target: lerpVec3(a.target, b.target, k),
        roll: a.roll + (b.roll - a.roll) * k,
        fov: a.fov + (b.fov - a.fov) * k,
        motionBlur: a.motionBlur + (b.motionBlur - a.motionBlur) * k,
      };
    }

    function applyAngleOffset(pose, yaw, pitch, zoomScale) {
      const y = Number(yaw) || 0;
      const p = Number(pitch) || 0;
      const z = Number(zoomScale) || 1.0;
      if (Math.abs(y) < 0.001 && Math.abs(p) < 0.001 && Math.abs(z - 1.0) < 0.001) {
        return pose;
      }
      const { pos, target, roll, fov, motionBlur } = pose;
      const rel = sub(pos, target);
      const rXZ = Math.hypot(rel[0], rel[2]);
      const baseR = Math.hypot(rXZ, rel[1]) || 1;
      const curYaw = Math.atan2(rel[0], -rel[2]) + y;
      const rAll = baseR * z;
      const curPitch = Math.max(-1.42, Math.min(1.48, Math.asin(rel[1] / baseR) + p));
      return {
        pos: [
          target[0] + Math.sin(curYaw) * Math.cos(curPitch) * rAll,
          target[1] + Math.sin(curPitch) * rAll,
          target[2] - Math.cos(curYaw) * Math.cos(curPitch) * rAll,
        ],
        target,
        roll,
        fov,
        motionBlur,
      };
    }

    function getSequenceTiming(seq) {
      let cursor = 0;
      const segments = (Array.isArray(seq) ? seq : []).map((step) => {
        const dur = Math.max(0.8, Math.min(10.0, Math.round((Number(step.duration) || 3.0) * 10) / 10));
        const trans = 0.0;
        const seg = { step, duration: dur, transition: trans, start: cursor, end: cursor + dur };
        cursor = Math.round((cursor + dur) * 100) / 100;
        return seg;
      });
      return { segments, totalDuration: cursor || 3.0 };
    }

    function resolveChainedStepAngles(segments) {
      const resolved = [];
      for (let i = 0; i < segments.length; i++) {
        const step = segments[i].step;
        let zoom = Number(step.zoomScale ?? 1.0) || 1.0;
        if (i > 0 && Math.abs(zoom - 1.0) < 0.04) {
          const prevSeg = segments[i - 1];
          const prevAng = resolved[i - 1];
          const prevEndPose = applyAngleOffset(
            computeSingleMovePose(prevSeg.step.moveId, 1, prevSeg.duration, true),
            prevAng.yaw,
            prevAng.pitch,
            prevAng.zoomScale
          );
          const prevEndDist = Math.hypot(
            prevEndPose.pos[0] - prevEndPose.target[0],
            prevEndPose.pos[1] - prevEndPose.target[1],
            prevEndPose.pos[2] - prevEndPose.target[2]
          ) || 1;
          const curStartPose = applyAngleOffset(
            computeSingleMovePose(step.moveId, 0, 0, true),
            step.yaw,
            step.pitch,
            1.0
          );
          const curStartDist = Math.hypot(
            curStartPose.pos[0] - curStartPose.target[0],
            curStartPose.pos[1] - curStartPose.target[1],
            curStartPose.pos[2] - curStartPose.target[2]
          ) || 1;
          const curEndPose = applyAngleOffset(
            computeSingleMovePose(step.moveId, 1, segments[i].duration, true),
            step.yaw,
            step.pitch,
            1.0
          );
          const curEndDist = Math.hypot(
            curEndPose.pos[0] - curEndPose.target[0],
            curEndPose.pos[1] - curEndPose.target[1],
            curEndPose.pos[2] - curEndPose.target[2]
          ) || 1;
          zoom = Math.max(0.18, Math.min(2.8, prevEndDist / curStartDist));
          if (curEndDist * zoom < 0.95) {
            zoom = Math.min(2.8, Math.max(zoom, 0.95 / curEndDist));
          }
        }
        resolved.push({
          yaw: Number(step.yaw) || 0,
          pitch: Number(step.pitch) || 0,
          zoomScale: zoom,
        });
      }
      return resolved;
    }

    function computeCameraPose(timeSec) {
      const seq = Array.isArray(state.sequence) ? state.sequence : [];
      const focusIdx = (state.exportPhaseNorm === null && state.editingSeqIndex >= 0 && state.editingSeqIndex < seq.length)
        ? state.editingSeqIndex
        : -1;

      if (!state.previewSingleMove && seq.length > 0) {
        const { segments, totalDuration } = getSequenceTiming(seq);
        state.seqTotalDuration = totalDuration;

        if (focusIdx >= 0) {
          const seg = segments[focusIdx];
          const dur = seg.duration;
          const p = (timeSec % dur) / dur;
          state.activeSeqIndex = focusIdx;
          state.seqCurrentTime = seg.start + p * dur;
          const basePose = computeSingleMovePose(seg.step.moveId, p, p * dur, false);
          return applyAngleOffset(basePose, seg.step.yaw, seg.step.pitch, seg.step.zoomScale);
        }

        if (seq.length >= 2) {
          const curTime = state.exportPhaseNorm !== null
            ? Math.max(0, Math.min(0.99999, state.exportPhaseNorm)) * totalDuration
            : Math.max(0, Math.min(totalDuration, timeSec));
          state.seqCurrentTime = curTime;
          let idx = curTime >= totalDuration - 0.0001
            ? segments.length - 1
            : segments.findIndex((s) => curTime >= s.start && curTime < s.end);
          if (idx < 0) idx = segments.length - 1;
          state.activeSeqIndex = idx;

          const chainedAngles = resolveChainedStepAngles(segments);
          const seg = segments[idx];
          const curAng = chainedAngles[idx];
          const localElapsed = Math.max(0, Math.min(seg.duration, curTime - seg.start));
          const localP = Math.max(0, Math.min(1, localElapsed / seg.duration));
          const curPose = applyAngleOffset(
            computeSingleMovePose(seg.step.moveId, localP, localElapsed, true),
            curAng.yaw,
            curAng.pitch,
            curAng.zoomScale
          );

          const blendWindow = seg.transition;
          const hasNext = idx < seq.length - 1 && blendWindow >= 0.05;
          if (hasNext && localElapsed > seg.duration - blendWindow) {
            const nextIdx = (idx + 1) % seq.length;
            const nextStep = segments[nextIdx].step;
            const nextAng = chainedAngles[nextIdx];
            const alpha = Math.max(0, Math.min(1, (localElapsed - (seg.duration - blendWindow)) / blendWindow));
            const nextPose = applyAngleOffset(
              computeSingleMovePose(nextStep.moveId, 0, 0, true),
              nextAng.yaw,
              nextAng.pitch,
              nextAng.zoomScale
            );
            return blendCameraPose(curPose, nextPose, alpha);
          }
          return curPose;
        }
      } else {
        state.seqTotalDuration = 0;
        state.seqCurrentTime = 0;
      }

      const cycle = 4.6;
      const p = state.exportPhaseNorm !== null
        ? Math.max(0, Math.min(1, state.exportPhaseNorm))
        : ((timeSec % cycle) / cycle);
      state.activeSeqIndex = 0;
      const basePose = computeSingleMovePose(state.moveId, p, p * cycle);
      return applyAngleOffset(basePose, state.dragYaw, state.dragPitch, state.dragZoomScale);
    }

    function projectPoint(pt, camPos, right, up, forward, w, h, focal) {
      const rel = sub(pt, camPos);
      const x = dot(rel, right);
      const y = dot(rel, up);
      const z = dot(rel, forward);
      if (z <= 0.15) return null;
      return [w / 2 + (x / z) * focal, h / 2 - (y / z) * focal, z];
    }

    // Optional Three.js WebGL Smooth Matte Art-Mannequin Renderer (hybrid with 2D Weather/HUD overlay!)
    let glEngine = null;
    function tryAttachGL() {
      if (glEngine || !window.CINEPROMPT_GL) return;
      const glCanvas = document.getElementById("studio-gl");
      if (!glCanvas) return;
      glEngine = window.CINEPROMPT_GL.create(glCanvas);
      if (glEngine) {
        glEngine.setSubject(state.subjectId);
        glEngine.setPose(state.poseId);
        if (state.customImage) glEngine.setCustomImage(state.customImage);
        if (glEngine.setHeroTransform) glEngine.setHeroTransform({ x: state.heroX, z: state.heroZ, rotDeg: state.heroRotDeg });
        if (glEngine.setProps) glEngine.setProps(state.sceneProps, state.selectedPropId);
      }
    }
    tryAttachGL();
    window.addEventListener("cineprompt-gl-ready", tryAttachGL);

    let isRecordingVideo = false;
    function drawDualOverlay(w, h, poseA, poseB) {
      const layout = state.dualCam.layout || "side";
      const activeSlot = state.dualCam.activeSlot || "A";
      const splitX = layout === "wipe"
        ? Math.max(24, Math.min(w - 24, Math.round(w * (state.dualCam.wipeRatio || 0.5))))
        : Math.floor(w / 2);

      // Active pane subtle border highlight
      ctx.save();
      if (layout === "side") {
        const isA = activeSlot === "A";
        ctx.strokeStyle = isA ? "rgba(226, 248, 85, 0.85)" : "rgba(56, 189, 248, 0.85)";
        ctx.lineWidth = 3;
        ctx.strokeRect(isA ? 1.5 : splitX + 1.5, 1.5, (isA ? splitX : w - splitX) - 3, h - 3);
      }

      // Center divider line
      ctx.strokeStyle = layout === "wipe" ? "#e2f855" : "rgba(255, 255, 255, 0.42)";
      ctx.lineWidth = layout === "wipe" ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.moveTo(splitX, 0);
      ctx.lineTo(splitX, h);
      ctx.stroke();

      // Wipe handle knob
      if (layout === "wipe") {
        const cy = h / 2;
        ctx.fillStyle = "rgba(17, 18, 21, 0.92)";
        ctx.strokeStyle = "#e2f855";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(splitX, cy, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#e2f855";
        ctx.font = "700 12px 'JetBrains Mono', monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("◀▶", splitX, cy + 0.5);
      }

      // Slot badges (CAM A on left, CAM B on right)
      const slotA = activeSlot === "A" ? captureActiveCameraSlot() : (state.dualCam.otherSlot || captureActiveCameraSlot());
      const slotB = activeSlot === "B" ? captureActiveCameraSlot() : (state.dualCam.otherSlot || captureActiveCameraSlot());
      const mvA = MOVES.find((m) => m.id === slotA.moveId) || MOVES[0];
      const mvB = MOVES.find((m) => m.id === slotB.moveId) || MOVES[0];
      const locA = (window.CINEPROMPT_I18N?.tMove?.(mvA, state.lang)?.label || mvA.label).replace(/\s*\([^)]*\)\s*/g, "").trim();
      const locB = (window.CINEPROMPT_I18N?.tMove?.(mvB, state.lang)?.label || mvB.label).replace(/\s*\([^)]*\)\s*/g, "").trim();

      const drawBadge = (x, y, label, detail, color, isActive, alignRight = false) => {
        ctx.save();
        ctx.font = "700 12px 'JetBrains Mono', ui-monospace, monospace";
        const tagTxt = isActive ? `● ${label}` : label;
        const fullTxt = `${tagTxt} · ${detail}`;
        const tw = ctx.measureText(fullTxt).width;
        const padX = 10;
        const boxW = tw + padX * 2;
        const boxH = 26;
        const bx = alignRight ? Math.max(8, x - boxW) : x;
        ctx.fillStyle = isActive ? "rgba(17, 18, 21, 0.9)" : "rgba(17, 18, 21, 0.72)";
        ctx.strokeStyle = isActive ? color : "rgba(255,255,255,0.22)";
        ctx.lineWidth = isActive ? 1.8 : 1;
        ctx.beginPath();
        ctx.roundRect(bx, y, boxW, boxH, 7);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillStyle = color;
        ctx.fillText(tagTxt, bx + padX, y + boxH / 2 + 0.5);
        const tagW = ctx.measureText(tagTxt).width;
        ctx.fillStyle = "rgba(245, 245, 242, 0.9)";
        ctx.font = "600 11px 'Pretendard Variable', system-ui, sans-serif";
        ctx.fillText(` · ${detail}`, bx + padX + tagW, y + boxH / 2 + 0.5);
        ctx.restore();
      };

      const eqMmA = Math.round(24 / (2 * Math.tan((poseA.fov * Math.PI) / 360)));
      const eqMmB = Math.round(24 / (2 * Math.tan((poseB.fov * Math.PI) / 360)));
      const distA = Math.hypot(poseA.pos[0], poseA.pos[1] - 1.5, poseA.pos[2]).toFixed(1);
      const distB = Math.hypot(poseB.pos[0], poseB.pos[1] - 1.5, poseB.pos[2]).toFixed(1);

      drawBadge(14, 14, "CAM A", `${locA} · ${eqMmA}mm · ${distA}m`, "#e2f855", activeSlot === "A", false);
      drawBadge(w - 14, 14, "CAM B", `${locB} · ${eqMmB}mm · ${distB}m`, "#38bdf8", activeSlot === "B", true);
      ctx.restore();
    }

    function drawFrame(hideHud = false) {
      const w = canvas.width;
      const h = canvas.height;
      const light = LIGHTS.find((l) => l.id === state.lightId) || LIGHTS[0];
      const pose = computeCameraPose(state.t);
      const isDual = Boolean(state.dualCam.enabled && !hideHud);

      let poseA = pose;
      let poseB = null;
      if (isDual) {
        const otherPose = computePoseForSlot(state.dualCam.otherSlot, state.t);
        if (state.dualCam.activeSlot === "A") {
          poseA = pose;
          poseB = otherPose;
        } else {
          poseA = otherPose;
          poseB = pose;
        }
      }

      if (glEngine) {
        // Hybrid WebGL mode: Three.js renders smooth studio mannequin + shadows; Canvas 2D renders weather FX + HUD!
        ctx.clearRect(0, 0, w, h);
        if (isDual && glEngine.renderDualPose) {
          glEngine.renderDualPose(poseA, poseB, state.dualCam.layout, state.dualCam.wipeRatio);
        } else {
          glEngine.renderPose(pose);
        }
      } else {
        // Fallback pure Canvas 2D perspective mode
        const forward = norm(sub(pose.target, pose.pos));
        let worldUp = Math.abs(forward[1]) > 0.98 ? [0, 0, 1] : [0, 1, 0];
        let right = norm(cross(worldUp, forward));
        let up = cross(forward, right);

        if (pose.roll !== 0) {
          const c = Math.cos(pose.roll), s = Math.sin(pose.roll);
          const nr = [right[0] * c + up[0] * s, right[1] * c + up[1] * s, right[2] * c + up[2] * s];
          const nu = [-right[0] * s + up[0] * c, -right[1] * s + up[1] * c, -right[2] * s + up[2] * c];
          right = nr;
          up = nu;
        }

        const focal = (h / 2) / Math.tan((pose.fov * Math.PI) / 360);

        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, light.skyTop);
        sky.addColorStop(1, light.skyBot);
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = light.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let g = -10; g <= 10; g += 1) {
          const a1 = projectPoint([g, 0, -10], pose.pos, right, up, forward, w, h, focal);
          const b1 = projectPoint([g, 0, 12], pose.pos, right, up, forward, w, h, focal);
          if (a1 && b1) { ctx.moveTo(a1[0], a1[1]); ctx.lineTo(b1[0], b1[1]); }
          const a2 = projectPoint([-10, 0, g], pose.pos, right, up, forward, w, h, focal);
          const b2 = projectPoint([10, 0, g], pose.pos, right, up, forward, w, h, focal);
          if (a2 && b2) { ctx.moveTo(a2[0], a2[1]); ctx.lineTo(b2[0], b2[1]); }
        }
        ctx.stroke();

        ctx.strokeStyle = "rgba(226, 248, 85, 0.34)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        let started = false;
        for (let i = 0; i <= 36; i++) {
          const ang = (i / 36) * Math.PI * 2;
          const p3 = projectPoint([Math.cos(ang) * 1.4, 0.01, Math.sin(ang) * 1.4], pose.pos, right, up, forward, w, h, focal);
          if (p3) {
            if (!started) { ctx.moveTo(p3[0], p3[1]); started = true; }
            else ctx.lineTo(p3[0], p3[1]);
          }
        }
        ctx.stroke();

        const allQuads = [];
        for (const q of getSubjectQuads()) {
          allQuads.push({ ...q, edge: "rgba(255,255,255,0.06)" });
        }

        const keyDir = norm(light.keyDir);
        const drawable = [];
        for (const q of allQuads) {
          const center = [
            (q.pts[0][0] + q.pts[2][0]) / 2,
            (q.pts[0][1] + q.pts[2][1]) / 2,
            (q.pts[0][2] + q.pts[2][2]) / 2
          ];
          const toCam = norm(sub(pose.pos, center));
          const facing = dot(q.n, toCam);
          if (facing < -0.1) continue;
          const proj = q.pts.map((p) => projectPoint(p, pose.pos, right, up, forward, w, h, focal));
          if (proj.some((p) => !p)) continue;
          const avgZ = (proj[0][2] + proj[1][2] + proj[2][2] + proj[3][2]) / 4;
          const diff = Math.max(0, dot(q.n, keyDir));
          const rim = Math.pow(1 - Math.max(0, facing), 2.4);
          const r = Math.min(255, Math.round((q.col[0] * (light.ambient[0] / 120 + diff * (light.keyCol[0] / 210))) + rim * light.rimCol[0] * 0.72));
          const g = Math.min(255, Math.round((q.col[1] * (light.ambient[1] / 120 + diff * (light.keyCol[1] / 210))) + rim * light.rimCol[1] * 0.72));
          const b = Math.min(255, Math.round((q.col[2] * (light.ambient[2] / 120 + diff * (light.keyCol[2] / 210))) + rim * light.rimCol[2] * 0.72));
          drawable.push({ proj, avgZ, fill: `rgb(${r},${g},${b})`, edge: q.edge });
        }
        drawable.sort((a, b) => b.avgZ - a.avgZ);
        for (const d of drawable) {
          ctx.beginPath();
          ctx.moveTo(d.proj[0][0], d.proj[0][1]);
          ctx.lineTo(d.proj[1][0], d.proj[1][1]);
          ctx.lineTo(d.proj[2][0], d.proj[2][1]);
          ctx.lineTo(d.proj[3][0], d.proj[3][1]);
          ctx.closePath();
          ctx.fillStyle = d.fill;
          ctx.fill();
          if (d.edge) {
            ctx.strokeStyle = d.edge;
            ctx.lineWidth = 0.75;
            ctx.stroke();
          }
        }
        if (state.subjectId === "custom" && state.customImage && state.customImage.naturalWidth > 0) {
          drawCustomPhotoStand(state.customImage, pose, right, up, forward, w, h, focal);
        }
      }

      // 4. Whip-pan horizontal motion streak overlay
      if (pose.motionBlur > 0.05) {
        ctx.fillStyle = `rgba(12, 16, 14, ${pose.motionBlur * 0.42})`;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = `rgba(255, 255, 255, ${pose.motionBlur * 0.32})`;
        ctx.lineWidth = 2;
        for (let y = 24; y < h; y += 26) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }
      }

      // 5. Real-time Weather / Environment / Atmosphere FX Overlay (only when user selects chips)
      if (state.atmospheres && state.atmospheres.length > 0) {
        drawAtmosphereFX(w, h, state.fxTime);
      }

      if (hideHud) return;

      if (isDual) {
        drawDualOverlay(w, h, poseA, poseB);
        if (mctx && miniCanvas) {
          drawMiniLocator(mctx, miniCanvas.width, miniCanvas.height, poseA, poseB, state.dualCam.activeSlot);
        }
        return;
      }

      // 6. Subtle cinema viewfinder frame guides & live telemetry
      ctx.strokeStyle = "rgba(255,255,255,0.16)";
      ctx.lineWidth = 1;
      const m = 18;
      // Corner brackets
      ctx.beginPath();
      ctx.moveTo(m, m + 16); ctx.lineTo(m, m); ctx.lineTo(m + 16, m);
      ctx.moveTo(w - m - 16, m); ctx.lineTo(w - m, m); ctx.lineTo(w - m, m + 16);
      ctx.moveTo(m, h - m - 16); ctx.lineTo(m, h - m); ctx.lineTo(m + 16, h - m);
      ctx.moveTo(w - m - 16, h - m); ctx.lineTo(w - m, h - m); ctx.lineTo(w - m, h - m - 16);
      ctx.stroke();

      // Center crosshair
      ctx.beginPath();
      ctx.moveTo(w / 2 - 8, h / 2); ctx.lineTo(w / 2 + 8, h / 2);
      ctx.moveTo(w / 2, h / 2 - 8); ctx.lineTo(w / 2, h / 2 + 8);
      ctx.stroke();

      // Live camera telemetry text
      const eqMm = Math.round(24 / (2 * Math.tan((pose.fov * Math.PI) / 360)));
      const dist = Math.hypot(pose.pos[0], pose.pos[1] - 1.5, pose.pos[2]).toFixed(1);
      const heightM = pose.pos[1].toFixed(1);
      const rollDeg = Math.round((pose.roll * 180) / Math.PI);

      const uiHud = window.CINEPROMPT_I18N?.UI?.[state.lang];
      const lblDist = uiHud?.hudDist || "거리";
      const lblH = uiHud?.hudHeight || "높이";
      const lblRoll = uiHud?.hudRoll || "기울기";

      const frozenTag = (state.moveId === "bullet-time" && state.atmospheres.length > 0) ? "  ·  TIME FROZEN" : "";
      ctx.font = "600 12px 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      ctx.fillStyle = "rgba(245, 245, 242, 0.9)";
      ctx.fillText(`CAM VIEW  |  ${eqMm}mm  ·  ${lblDist} ${dist}m  ·  ${lblH} ${heightM}m  ·  ${lblRoll} ${rollDeg}°${frozenTag}`, 28, 34);

      // 7. Draw live Top + Side external camera locator mini-map so user NEVER confuses viewpoint!
      if (mctx && miniCanvas) {
        drawMiniLocator(mctx, miniCanvas.width, miniCanvas.height, pose);
      }
    }

    function drawCustomPhotoStand(img, pose, right, up, forward, w, h, focal) {
      const aspect = Math.max(0.55, Math.min(1.85, img.naturalWidth / img.naturalHeight));
      const boardH = 2.05;
      const boardW = boardH * aspect;
      const yBot = 0.34;
      const yTop = yBot + boardH;
      const halfW = boardW / 2;

      const toCam = norm(sub(pose.pos, [0, (yBot + yTop) / 2, 0]));
      const frontFacing = dot([0, 0, -1], toCam) >= -0.02;

      const cTL = projectPoint([-halfW, yTop, 0], pose.pos, right, up, forward, w, h, focal);
      const cTR = projectPoint([halfW, yTop, 0], pose.pos, right, up, forward, w, h, focal);
      const cBR = projectPoint([halfW, yBot, 0], pose.pos, right, up, forward, w, h, focal);
      const cBL = projectPoint([-halfW, yBot, 0], pose.pos, right, up, forward, w, h, focal);
      if (!cTL || !cTR || !cBR || !cBL) return;

      if (!frontFacing) {
        // Back panel of 2D reference card when orbited behind
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cTL[0], cTL[1]);
        ctx.lineTo(cTR[0], cTR[1]);
        ctx.lineTo(cBR[0], cBR[1]);
        ctx.lineTo(cBL[0], cBL[1]);
        ctx.closePath();
        ctx.fillStyle = "#1b1e25";
        ctx.fill();
        ctx.strokeStyle = "rgba(226, 248, 85, 0.45)";
        ctx.lineWidth = 1.4;
        ctx.stroke();
        const mx = (cTL[0] + cTR[0] + cBR[0] + cBL[0]) / 4;
        const my = (cTL[1] + cTR[1] + cBR[1] + cBL[1]) / 4;
        ctx.fillStyle = "rgba(245, 245, 242, 0.55)";
        ctx.font = "700 11px 'JetBrains Mono', monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("2D REF · BACK", mx, my);
        ctx.restore();
        return;
      }

      // 12-strip true perspective-projected texture mapping for 2D Canvas
      const strips = 12;
      const sw = img.naturalWidth / strips;
      const sh = img.naturalHeight;
      for (let i = 0; i < strips; i++) {
        const u0 = i / strips;
        const u1 = (i + 1) / strips;
        const x0 = -halfW + boardW * u0;
        const x1 = -halfW + boardW * u1;
        const p0 = projectPoint([x0, yTop, 0], pose.pos, right, up, forward, w, h, focal);
        const p1 = projectPoint([x1, yTop, 0], pose.pos, right, up, forward, w, h, focal);
        const p2 = projectPoint([x1, yBot, 0], pose.pos, right, up, forward, w, h, focal);
        const p3 = projectPoint([x0, yBot, 0], pose.pos, right, up, forward, w, h, focal);
        if (!p0 || !p1 || !p2 || !p3) continue;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(p0[0], p0[1]);
        ctx.lineTo(p1[0] + 0.6, p1[1]);
        ctx.lineTo(p2[0] + 0.6, p2[1]);
        ctx.lineTo(p3[0], p3[1]);
        ctx.closePath();
        ctx.clip();

        const dx1 = p1[0] - p0[0];
        const dy1 = p1[1] - p0[1];
        const dx2 = p3[0] - p0[0];
        const dy2 = p3[1] - p0[1];
        ctx.transform(dx1 / sw, dy1 / sw, dx2 / sh, dy2 / sh, p0[0], p0[1]);
        ctx.drawImage(img, i * sw, 0, sw + 0.5, sh, 0, 0, sw + 0.5, sh);
        ctx.restore();
      }

      // Crisp Acid Lime studio frame border around user reference card
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cTL[0], cTL[1]);
      ctx.lineTo(cTR[0], cTR[1]);
      ctx.lineTo(cBR[0], cBR[1]);
      ctx.lineTo(cBL[0], cBL[1]);
      ctx.closePath();
      ctx.strokeStyle = "rgba(226, 248, 85, 0.55)";
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }

    function fxHash(n) {
      const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
      return s - Math.floor(s);
    }

    function drawAtmosphereFX(w, h, t) {
      const fx = new Set(state.atmospheres);
      ctx.save();

      // 1. Wet Neon Floor Reflections & Atmospheric Bokeh
      if (fx.has("neon-wet-glow")) {
        const gL = ctx.createRadialGradient(w * 0.22, h * 0.84, 10, w * 0.22, h * 0.84, w * 0.42);
        gL.addColorStop(0, "rgba(34, 211, 238, 0.34)");
        gL.addColorStop(1, "rgba(34, 211, 238, 0)");
        ctx.fillStyle = gL;
        ctx.fillRect(0, 0, w, h);

        const gR = ctx.createRadialGradient(w * 0.78, h * 0.82, 10, w * 0.78, h * 0.82, w * 0.42);
        gR.addColorStop(0, "rgba(236, 72, 153, 0.32)");
        gR.addColorStop(1, "rgba(236, 72, 153, 0)");
        ctx.fillStyle = gR;
        ctx.fillRect(0, 0, w, h);

        for (let i = 0; i < 14; i++) {
          const bx = ((fxHash(i + 10) * w + Math.sin(t * 0.4 + i) * 18) % w + w) % w;
          const by = h * (0.16 + fxHash(i + 30) * 0.68);
          const br = 8 + fxHash(i + 50) * 16;
          ctx.drawImage(i % 2 === 0 ? SPRITES.bokehCyan : SPRITES.bokehPink, bx - br, by - br, br * 2, br * 2);
        }
      }

      // 2. Golden Volumetric Sunbeams & Floating Dust Motes
      if (fx.has("sunbeams-dust")) {
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        for (let i = 0; i < 5; i++) {
          const xTop = w * (0.52 + i * 0.12) + Math.sin(t * 0.35 + i) * 16;
          const beamW = 48 + (i % 3) * 26;
          const grad = ctx.createLinearGradient(xTop, 0, xTop - w * 0.38, h);
          grad.addColorStop(0, "rgba(255, 226, 138, 0.24)");
          grad.addColorStop(0.6, "rgba(255, 210, 110, 0.1)");
          grad.addColorStop(1, "rgba(255, 210, 110, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(xTop, 0);
          ctx.lineTo(xTop + beamW, 0);
          ctx.lineTo(xTop + beamW - w * 0.42, h);
          ctx.lineTo(xTop - w * 0.48, h);
          ctx.closePath();
          ctx.fill();
        }
        for (let i = 0; i < 42; i++) {
          const mx = ((fxHash(i + 100) * w + Math.sin(t * 0.55 + i) * 24) % w + w) % w;
          const my = ((fxHash(i + 150) * h + t * (6 + fxHash(i) * 8)) % h + h) % h;
          const alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.4 + i * 1.7));
          ctx.fillStyle = `rgba(255, 236, 175, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(mx, my, 1.2 + fxHash(i + 200) * 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 3. Desert Sandstorm Haze + Fast Grit Streaks
      if (fx.has("sandstorm")) {
        const sg = ctx.createLinearGradient(0, 0, 0, h);
        sg.addColorStop(0, "rgba(180, 128, 58, 0.22)");
        sg.addColorStop(1, "rgba(161, 98, 34, 0.42)");
        ctx.fillStyle = sg;
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = "rgba(245, 208, 138, 0.42)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let i = 0; i < 95; i++) {
          const spd = 480 + fxHash(i + 310) * 420;
          const sx = ((fxHash(i + 320) * (w + 160) + t * spd) % (w + 160)) - 80;
          const sy = fxHash(i + 330) * h + Math.sin(t * 3 + i) * 6;
          const len = 24 + fxHash(i + 340) * 44;
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + len, sy + len * 0.08);
        }
        ctx.stroke();
      }

      // 4. Dense Rolling Fog / Mist
      if (fx.has("dense-fog")) {
        const fg = ctx.createLinearGradient(0, h * 0.28, 0, h);
        fg.addColorStop(0, "rgba(218, 228, 232, 0)");
        fg.addColorStop(0.55, "rgba(210, 222, 228, 0.24)");
        fg.addColorStop(1, "rgba(220, 230, 235, 0.46)");
        ctx.fillStyle = fg;
        ctx.fillRect(0, 0, w, h);

        for (let i = 0; i < 7; i++) {
          const cx = ((fxHash(i + 400) * (w + 360) + t * (16 + i * 5)) % (w + 360)) - 180;
          const cy = h * (0.48 + (i % 3) * 0.18);
          const rx = 180 + (i % 3) * 75;
          const puff = ctx.createRadialGradient(cx, cy, 12, cx, cy, rx);
          puff.addColorStop(0, "rgba(226, 234, 238, 0.24)");
          puff.addColorStop(1, "rgba(226, 234, 238, 0)");
          ctx.fillStyle = puff;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, rx * 0.42, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 5. Billowing Battle Smoke & Dust
      if (fx.has("battle-smoke")) {
        for (let i = 0; i < 11; i++) {
          const cx = ((fxHash(i + 500) * (w + 320) + t * (24 + (i % 4) * 10)) % (w + 320)) - 160;
          const cy = h * (0.45 + fxHash(i + 520) * 0.48) - Math.sin(t * 0.7 + i) * 18;
          const r = 90 + fxHash(i + 540) * 95;
          const sm = ctx.createRadialGradient(cx, cy, 8, cx, cy, r);
          sm.addColorStop(0, i % 3 === 0 ? "rgba(180, 148, 118, 0.26)" : "rgba(135, 142, 148, 0.28)");
          sm.addColorStop(1, "rgba(80, 84, 88, 0)");
          ctx.fillStyle = sm;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 6. Rising Steam & Warm Vapor
      if (fx.has("steam-vapor")) {
        for (let i = 0; i < 10; i++) {
          const cycle = (t * (0.22 + (i % 3) * 0.06) + fxHash(i + 600)) % 1;
          const sx = w * (0.14 + fxHash(i + 620) * 0.72) + Math.sin(t * 1.4 + i) * 28;
          const sy = h * (1.02 - cycle * 0.78);
          const sr = 42 + cycle * 74;
          const alpha = Math.sin(cycle * Math.PI) * 0.26;
          const vg = ctx.createRadialGradient(sx, sy, 4, sx, sy, sr);
          vg.addColorStop(0, `rgba(240, 246, 250, ${alpha.toFixed(3)})`);
          vg.addColorStop(1, "rgba(240, 246, 250, 0)");
          ctx.fillStyle = vg;
          ctx.beginPath();
          ctx.arc(sx, sy, sr, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 7. Heavy Torrential Rain (dense fast near-vertical streaks + floor splash ripples)
      if (fx.has("heavy-rain")) {
        ctx.fillStyle = "rgba(18, 32, 52, 0.18)";
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = "rgba(186, 224, 255, 0.52)";
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        for (let i = 0; i < 150; i++) {
          const speed = 780 + fxHash(i + 700) * 460;
          const len = 26 + fxHash(i + 720) * 24;
          const rx = ((fxHash(i + 740) * (w + 120) - t * speed * 0.14) % (w + 120) + (w + 120)) % (w + 120) - 60;
          const ry = ((fxHash(i + 760) * (h + 80) + t * speed) % (h + 80)) - 40;
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - len * 0.14, ry + len);
        }
        ctx.stroke();

        // Floor splash ripples
        ctx.strokeStyle = "rgba(186, 224, 255, 0.34)";
        ctx.lineWidth = 1;
        for (let i = 0; i < 18; i++) {
          const cyc = (t * 2.6 + fxHash(i + 780)) % 1;
          const sx = fxHash(i + 790) * w;
          const sy = h * (0.74 + fxHash(i + 795) * 0.22);
          ctx.beginPath();
          ctx.ellipse(sx, sy, 4 + cyc * 14, 1.5 + cyc * 4, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // 8. Wind-Swept Drifting Rain (strongly slanted wispy rain streaks)
      if (fx.has("drifting-rain")) {
        ctx.strokeStyle = "rgba(196, 232, 255, 0.44)";
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        for (let i = 0; i < 95; i++) {
          const speed = 440 + fxHash(i + 800) * 280;
          const len = 22 + fxHash(i + 820) * 20;
          const windX = 0.68 + Math.sin(t * 1.4) * 0.15;
          const rx = ((fxHash(i + 840) * (w + 200) + t * speed * windX) % (w + 200)) - 100;
          const ry = ((fxHash(i + 860) * (h + 80) + t * speed) % (h + 80)) - 40;
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx + len * windX, ry + len);
        }
        ctx.stroke();
      }

      // 9. Heavy Soft Snowflakes (cached offscreen sprite for 60fps mobile perf)
      if (fx.has("heavy-snow")) {
        for (let i = 0; i < 72; i++) {
          const speed = 52 + fxHash(i + 900) * 65;
          const r = 2.8 + fxHash(i + 920) * 4.4;
          const sx = ((fxHash(i + 940) * w + Math.sin(t * (1.2 + fxHash(i) * 1.2) + i) * 32) % w + w) % w;
          const sy = ((fxHash(i + 960) * (h + 40) + t * speed) % (h + 40)) - 20;
          ctx.drawImage(SPRITES.snow, sx - r, sy - r, r * 2, r * 2);
        }
      }

      // 10. Fierce Swirling Blizzard
      if (fx.has("blizzard")) {
        ctx.fillStyle = "rgba(210, 230, 248, 0.13)";
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = "rgba(240, 248, 255, 0.56)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let i = 0; i < 120; i++) {
          const speed = 560 + fxHash(i + 1000) * 420;
          const len = 14 + fxHash(i + 1020) * 24;
          const bx = ((fxHash(i + 1040) * (w + 180) + t * speed) % (w + 180)) - 90;
          const by = ((fxHash(i + 1060) * (h + 80) + t * speed * 0.28 + Math.sin(t * 4 + i) * 10) % (h + 80)) - 40;
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + len, by + len * 0.26);
        }
        ctx.stroke();
      }

      // 11. Strong Gusting Wind Ribbons
      if (fx.has("strong-wind")) {
        ctx.lineCap = "round";
        for (let i = 0; i < 16; i++) {
          const speed = 520 + (i % 4) * 140;
          const wx = ((fxHash(i + 1100) * (w + 320) + t * speed) % (w + 320)) - 220;
          const wy = h * (0.14 + fxHash(i + 1120) * 0.72);
          const len = 90 + (i % 3) * 55;
          const wg = ctx.createLinearGradient(wx, wy, wx + len, wy);
          wg.addColorStop(0, "rgba(255,255,255,0)");
          wg.addColorStop(0.5, "rgba(232, 245, 255, 0.34)");
          wg.addColorStop(1, "rgba(255,255,255,0)");
          ctx.strokeStyle = wg;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(wx, wy);
          ctx.quadraticCurveTo(wx + len * 0.5, wy + Math.sin(t * 5 + i) * 14, wx + len, wy - 4);
          ctx.stroke();
        }
      }

      // 12. Explosive Sea Water Spray
      if (fx.has("water-spray")) {
        for (let i = 0; i < 75; i++) {
          const cyc = (t * (0.95 + fxHash(i + 1200) * 0.7) + fxHash(i + 1210)) % 1;
          const startX = fxHash(i + 1220) * w;
          const vx = (fxHash(i + 1230) - 0.5) * 160;
          const peakH = 120 + fxHash(i + 1240) * 210;
          const px = startX + vx * cyc;
          const py = h + 10 - (4 * cyc * (1 - cyc) * peakH);
          const alpha = (1 - cyc) * 0.72;
          ctx.fillStyle = `rgba(210, 246, 255, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(px, py, 1.8 + fxHash(i + 1250) * 3.0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 13. Glowing Rising Fire Embers & Sparks (cached offscreen sprite)
      if (fx.has("embers-sparks")) {
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        for (let i = 0; i < 65; i++) {
          const speed = 62 + fxHash(i + 1300) * 95;
          const ex = ((fxHash(i + 1320) * w + t * 38 + Math.sin(t * 2.8 + i) * 28) % w + w) % w;
          const ey = h - (((fxHash(i + 1340) * (h + 40) + t * speed) % (h + 40)) - 20);
          const pulse = 0.55 + 0.45 * Math.sin(t * 7 + i * 2.1);
          const rad = (2.2 + fxHash(i + 1360) * 3.8) * 2.4;
          ctx.globalAlpha = pulse;
          ctx.drawImage(SPRITES.ember, ex - rad, ey - rad, rad * 2, rad * 2);
        }
        ctx.restore();
      }

      // 14. Falling Petals & Autumn Leaves
      if (fx.has("petals-leaves")) {
        for (let i = 0; i < 42; i++) {
          const speed = 58 + fxHash(i + 1400) * 55;
          const px = ((fxHash(i + 1420) * (w + 120) + t * 65 + Math.sin(t * 2.2 + i) * 30) % (w + 120)) - 60;
          const py = ((fxHash(i + 1440) * (h + 60) + t * speed) % (h + 60)) - 30;
          const rot = t * (1.8 + (i % 3) * 0.6) + i;
          const rx = 5 + (i % 3) * 2.2;
          const ry = 2.6 + (i % 2) * 1.4;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(rot);
          ctx.fillStyle = i % 3 === 0 ? "rgba(251, 146, 60, 0.85)" : "rgba(249, 168, 212, 0.86)";
          ctx.beginPath();
          ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 15. Lightning Bolt & Momentary Storm Flash
      if (fx.has("lightning")) {
        const cycle = t % 2.4;
        const flash = cycle < 0.14 ? (1 - cycle / 0.14) : (cycle > 0.2 && cycle < 0.3 ? (1 - (cycle - 0.2) / 0.1) * 0.7 : 0);
        if (flash > 0.02) {
          ctx.fillStyle = `rgba(215, 228, 255, ${(flash * 0.28).toFixed(3)})`;
          ctx.fillRect(0, 0, w, h);

          const boltIdx = Math.floor(t / 2.4);
          let bx = w * (0.2 + fxHash(boltIdx + 1500) * 0.6);
          let by = 0;
          ctx.save();
          ctx.strokeStyle = `rgba(240, 246, 255, ${Math.min(1, flash * 1.25).toFixed(2)})`;
          ctx.shadowColor = "rgba(147, 197, 253, 0.95)";
          ctx.shadowBlur = 16;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          for (let seg = 1; seg <= 9; seg++) {
            bx += (fxHash(boltIdx * 23 + seg * 7) - 0.5) * 68;
            by = (seg / 9) * h * 0.72;
            ctx.lineTo(bx, by);
          }
          ctx.stroke();
          ctx.restore();
        }
      }

      // 16. Realistic Glossy Raindrops Clinging to Camera Lens Glass
      if (fx.has("lens-raindrops")) {
        for (let i = 0; i < 18; i++) {
          const lx = fxHash(i + 1600) * (w - 80) + 40;
          const trickle = ((fxHash(i + 1620) * h + t * (8 + (i % 4) * 5)) % (h + 40)) - 20;
          const lr = 5 + fxHash(i + 1640) * 8.5;
          ctx.save();
          const dg = ctx.createRadialGradient(lx - lr * 0.28, trickle - lr * 0.28, 1, lx, trickle, lr);
          dg.addColorStop(0, "rgba(255, 255, 255, 0.65)");
          dg.addColorStop(0.35, "rgba(190, 225, 255, 0.16)");
          dg.addColorStop(0.85, "rgba(15, 23, 42, 0.32)");
          dg.addColorStop(1, "rgba(255, 255, 255, 0.24)");
          ctx.fillStyle = dg;
          ctx.beginPath();
          ctx.ellipse(lx, trickle, lr * 0.88, lr * 1.08, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
          ctx.lineWidth = 0.8;
          ctx.stroke();
          ctx.restore();
        }
      }

      ctx.restore();
    }

    function drawCamMarker(c, x, y, tx, ty, opts = null) {
      const ang = Math.atan2(ty - y, tx - x);
      const dist = Math.hypot(tx - x, ty - y);
      const coneLen = Math.min(26, Math.max(12, dist * 0.55));
      const spread = 0.34;
      const strokeCol = opts?.stroke || "#f59e0b";
      const coneCol = opts?.cone || "rgba(245, 158, 11, 0.22)";
      const lineCol = opts?.line || "rgba(245, 158, 11, 0.72)";
      const bgCol = opts?.bg || "rgba(254, 243, 199, 0.96)";
      const tag = opts?.tag || "";

      // Translucent FOV cone pointing from camera toward subject
      c.save();
      c.fillStyle = coneCol;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(ang - spread) * coneLen, y + Math.sin(ang - spread) * coneLen);
      c.lineTo(x + Math.cos(ang + spread) * coneLen, y + Math.sin(ang + spread) * coneLen);
      c.closePath();
      c.fill();

      // Dashed sightline
      c.strokeStyle = lineCol;
      c.lineWidth = 1.2;
      c.setLineDash([3, 2]);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(tx, ty);
      c.stroke();
      c.setLineDash([]);

      // High-visibility bright badge behind camera icon/letter
      c.fillStyle = bgCol;
      c.strokeStyle = strokeCol;
      c.lineWidth = opts?.active ? 2.2 : 1.6;
      c.beginPath();
      c.arc(x, y, tag ? 9.5 : 11.5, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      c.textAlign = "center";
      c.textBaseline = "middle";
      if (tag) {
        c.fillStyle = "#111215";
        c.font = "800 11px 'JetBrains Mono', ui-monospace, monospace";
        c.fillText(tag, x, y + 0.5);
      } else {
        c.font = "14px 'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif";
        c.fillText("🎥", x, y + 0.5);
      }
      c.restore();
    }

    function drawSubjectMarker(c, x, y) {
      c.save();
      c.fillStyle = "rgba(226, 248, 85, 0.22)";
      c.beginPath();
      c.arc(x, y, 9, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#e2f855";
      c.beginPath();
      c.arc(x, y, 4.8, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    function drawMiniLocator(c, mw, mh, pose, poseB = null, activeDualSlot = "A") {
      const uiMini = window.CINEPROMPT_I18N?.UI?.[state.lang];
      const lblTop = uiMini?.miniTop || "TOP (위)";
      const lblSide = uiMini?.miniSide || "SIDE (옆)";

      c.clearRect(0, 0, mw, mh);
      c.fillStyle = "rgba(17, 18, 21, 0.92)";
      c.fillRect(0, 0, mw, mh);
      c.strokeStyle = "rgba(255,255,255,0.14)";
      c.strokeRect(0.5, 0.5, mw - 1, mh - 1);

      const half = mw / 2;
      c.beginPath();
      c.moveTo(half, 0);
      c.lineTo(half, mh);
      c.stroke();

      // Left half: TOP VIEW (X, Z)
      const tcx = half * 0.5;
      const tcy = mh * 0.58;
      const scale = 6.4;
      c.fillStyle = "#e2f855";
      c.font = "700 10px 'JetBrains Mono', ui-monospace, monospace";
      c.textAlign = "left";
      c.textBaseline = "alphabetic";
      c.fillText(lblTop, 8, 15);
      // Camera in TOP
      const cx = Math.max(15, Math.min(half - 15, tcx + pose.pos[0] * scale));
      const cz = Math.max(28, Math.min(mh - 15, tcy - pose.pos[2] * scale));
      drawSubjectMarker(c, tcx, tcy);
      if (state.sceneProps.length) {
        for (const p of state.sceneProps) {
          const px = Math.max(8, Math.min(half - 8, tcx + (Number(p.x) || 0) * scale));
          const pz = Math.max(22, Math.min(mh - 8, tcy - (Number(p.z) || 0) * scale));
          c.save();
          c.fillStyle = p.uid === state.selectedPropId ? "#e2f855" : "#38bdf8";
          c.beginPath();
          c.arc(px, pz, 4, 0, Math.PI * 2);
          c.fill();
          c.restore();
        }
      }
      if (poseB) {
        let cxB = Math.max(15, Math.min(half - 15, tcx + poseB.pos[0] * scale));
        let czB = Math.max(28, Math.min(mh - 15, tcy - poseB.pos[2] * scale));
        let cxA = cx;
        if (Math.hypot(cxA - cxB, cz - czB) < 10) {
          cxA = Math.max(12, cxA - 6);
          cxB = Math.min(half - 12, cxB + 6);
        }
        const optA = { tag: "A", bg: "#e2f855", stroke: "#111215", cone: "rgba(226,248,85,0.22)", line: "rgba(226,248,85,0.78)", active: activeDualSlot === "A" };
        const optB = { tag: "B", bg: "#38bdf8", stroke: "#111215", cone: "rgba(56,189,248,0.22)", line: "rgba(56,189,248,0.78)", active: activeDualSlot === "B" };
        if (activeDualSlot === "B") {
          drawCamMarker(c, cxA, cz, tcx, tcy, optA);
          drawCamMarker(c, cxB, czB, tcx, tcy, optB);
        } else {
          drawCamMarker(c, cxB, czB, tcx, tcy, optB);
          drawCamMarker(c, cxA, cz, tcx, tcy, optA);
        }
      } else {
        drawCamMarker(c, cx, cz, tcx, tcy);
      }

      // Right half: SIDE VIEW (dist, Y height)
      const scx = half + half * 0.68;
      const floorY = mh - 14;
      c.fillStyle = "#f59e0b";
      c.font = "700 10px 'JetBrains Mono', ui-monospace, monospace";
      c.textAlign = "left";
      c.textBaseline = "alphabetic";
      c.fillText(lblSide, half + 8, 15);
      c.strokeStyle = "rgba(255,255,255,0.2)";
      c.beginPath();
      c.moveTo(half + 8, floorY);
      c.lineTo(mw - 8, floorY);
      c.stroke();
      // Subject at eye level
      const sy = floorY - 1.5 * 8.6;
      const horizDist = Math.hypot(pose.pos[0], pose.pos[2]);
      const csx = Math.max(half + 15, Math.min(mw - 15, scx - horizDist * 6.4));
      const csy = Math.max(28, Math.min(floorY - 6, floorY - pose.pos[1] * 8.6));
      drawSubjectMarker(c, scx, sy);
      if (state.sceneProps.length) {
        for (const p of state.sceneProps) {
          const pDist = Math.hypot(Number(p.x) || 0, Number(p.z) || 0);
          const psx = Math.max(half + 8, Math.min(mw - 8, scx - pDist * 4.8));
          const psy = Math.max(22, Math.min(floorY - 4, floorY - (0.6 + (Number(p.y) || 0)) * 8.6));
          c.save();
          c.fillStyle = p.uid === state.selectedPropId ? "#e2f855" : "#38bdf8";
          c.beginPath();
          c.arc(psx, psy, 3.8, 0, Math.PI * 2);
          c.fill();
          c.restore();
        }
      }
      if (poseB) {
        const horizDistB = Math.hypot(poseB.pos[0], poseB.pos[2]);
        const csxB = Math.max(half + 15, Math.min(mw - 15, scx - horizDistB * 6.4));
        const csyB = Math.max(28, Math.min(floorY - 6, floorY - poseB.pos[1] * 8.6));
        const optA = { tag: "A", bg: "#e2f855", stroke: "#111215", cone: "rgba(226,248,85,0.22)", line: "rgba(226,248,85,0.78)", active: activeDualSlot === "A" };
        const optB = { tag: "B", bg: "#38bdf8", stroke: "#111215", cone: "rgba(56,189,248,0.22)", line: "rgba(56,189,248,0.78)", active: activeDualSlot === "B" };
        if (activeDualSlot === "B") {
          drawCamMarker(c, csx, csy, scx, sy, optA);
          drawCamMarker(c, csxB, csyB, scx, sy, optB);
        } else {
          drawCamMarker(c, csxB, csyB, scx, sy, optB);
          drawCamMarker(c, csx, csy, scx, sy, optA);
        }
      } else {
        drawCamMarker(c, csx, csy, scx, sy);
      }
    }

    // Drag-to-orbit + direct viewport Move/Rotate raycasting + 2-finger pinch-to-zoom + wheel
    const activePointers = new Map();
    let lastPinchDist = 0;
    let stageDrag = null;
    let wipeDragging = false;
    let pointerDownPos = null;
    let pointerMovedPx = 0;

    function getCanvasNdc(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const ndcX = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ndcY = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      return { ndcX, ndcY };
    }

    function wrapDeg180(deg) {
      let d = Math.round(deg) % 360;
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      return d;
    }

    function applyHeroPatch(patch = {}) {
      if (typeof patch.x === "number" && Number.isFinite(patch.x)) state.heroX = Math.max(-6, Math.min(6, Math.round(patch.x * 10) / 10));
      if (typeof patch.z === "number" && Number.isFinite(patch.z)) state.heroZ = Math.max(-6, Math.min(6, Math.round(patch.z * 10) / 10));
      if (typeof patch.rotDeg === "number" && Number.isFinite(patch.rotDeg)) state.heroRotDeg = wrapDeg180(patch.rotDeg);
      glEngine?.setHeroTransform?.({ x: state.heroX, z: state.heroZ, rotDeg: state.heroRotDeg });
    }

    function applyPropPatch(uid, patch = {}) {
      if (uid === "__hero__") {
        applyHeroPatch(patch);
        onStateChange?.();
        return;
      }
      const idx = state.sceneProps.findIndex((p) => p.uid === uid);
      if (idx < 0) return;
      const cur = state.sceneProps[idx];
      const next = { ...cur };
      if (typeof patch.x === "number" && Number.isFinite(patch.x)) next.x = Math.max(-6, Math.min(6, Math.round(patch.x * 10) / 10));
      if (typeof patch.y === "number" && Number.isFinite(patch.y)) next.y = Math.max(0, Math.min(5, Math.round(patch.y * 10) / 10));
      if (typeof patch.z === "number" && Number.isFinite(patch.z)) next.z = Math.max(-6, Math.min(6, Math.round(patch.z * 10) / 10));
      if (typeof patch.rotDeg === "number" && Number.isFinite(patch.rotDeg)) next.rotDeg = wrapDeg180(patch.rotDeg);
      if (typeof patch.scale === "number" && Number.isFinite(patch.scale)) next.scale = Math.max(0.4, Math.min(2.0, Math.round(patch.scale * 20) / 20));
      if (typeof patch.pose === "string") {
        next.pose = patch.pose;
        next.motion = "none";
      }
      if (typeof patch.motion === "string") {
        next.motion = MOTIONS.some((m) => m.id === patch.motion) ? patch.motion : "none";
      }
      state.sceneProps = state.sceneProps.map((p, i) => (i === idx ? next : p));
      glEngine?.setProps?.(state.sceneProps, state.selectedPropId);
      onStateChange?.();
    }

    function getStageItemState(uid) {
      if (uid === "__hero__") return { uid: "__hero__", x: state.heroX, y: 0, z: state.heroZ, rotDeg: state.heroRotDeg };
      return state.sceneProps.find((p) => p.uid === uid) || null;
    }

    function getPinchDist() {
      const pts = Array.from(activePointers.values());
      if (pts.length < 2) return 0;
      return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }

    canvas.addEventListener("pointerdown", (e) => {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { canvas.setPointerCapture(e.pointerId); } catch {}
      pointerDownPos = { x: e.clientX, y: e.clientY };
      pointerMovedPx = 0;

      if (activePointers.size === 1) {
        if (state.dualCam.enabled) {
          const rect = canvas.getBoundingClientRect();
          const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
          if (state.dualCam.layout === "wipe") {
            const splitPx = rect.width * (state.dualCam.wipeRatio || 0.5);
            if (Math.abs((e.clientX - rect.left) - splitPx) <= 22) {
              wipeDragging = true;
              state.dragging = false;
              return;
            }
          } else {
            const clickedSlot = relX < 0.5 ? "A" : "B";
            if (switchDualSlotInternal(clickedSlot)) {
              onStateChange?.();
            }
          }
        }

        const { ndcX, ndcY } = getCanvasNdc(e.clientX, e.clientY);
        const effMode = e.shiftKey ? "move" : state.interactionMode;

        if (effMode === "move" && glEngine?.pickStageObject) {
          const hit = glEngine.pickStageObject(ndcX, ndcY);
          const uid = hit?.uid || state.selectedPropId || "__hero__";
          const item = getStageItemState(uid);
          if (item) {
            state.selectedPropId = uid;
            glEngine.setProps?.(state.sceneProps, state.selectedPropId);
            const curPose = computeCameraPose(state.t);
            const fwd = norm(sub(curPose.target, curPose.pos));
            const fwdLenXZ = Math.hypot(fwd[0], fwd[2]) || 1;
            const fwdXZ = [fwd[0] / fwdLenXZ, fwd[2] / fwdLenXZ];
            const rightXZ = [fwdXZ[1], -fwdXZ[0]];
            const dist = Math.max(2.5, Math.min(12.0, Math.hypot(curPose.pos[0] - (Number(item.x) || 0), curPose.pos[2] - (Number(item.z) || 0))));
            const rectH = Math.max(200, canvas.getBoundingClientRect().height);
            const fovRad = ((Number(curPose.fov) || 42) * Math.PI) / 180;
            const metersPerPx = (2 * dist * Math.tan(fovRad / 2)) / rectH;
            const depthGain = Math.min(1.8, 1.0 / Math.max(0.55, Math.abs(fwd[1]) + 0.55));
            stageDrag = {
              uid,
              mode: "move",
              rightXZ,
              fwdXZ,
              metersPerPx,
              depthGain,
              startX: Number(item.x) || 0,
              startZ: Number(item.z) || 0,
              startClientX: e.clientX,
              startClientY: e.clientY,
            };
            onStateChange?.();
            return;
          }
        }

        if (effMode === "rotate" && glEngine?.pickStageObject) {
          const hit = glEngine.pickStageObject(ndcX, ndcY);
          const uid = hit?.uid || state.selectedPropId || "__hero__";
          const item = getStageItemState(uid);
          if (item) {
            state.selectedPropId = uid;
            glEngine.setProps?.(state.sceneProps, state.selectedPropId);
            stageDrag = {
              uid,
              mode: "rotate",
              startRotDeg: Number(item.rotDeg) || 0,
              startClientX: e.clientX,
            };
            onStateChange?.();
            return;
          }
        }

        stageDrag = null;
        state.dragging = true;
        state.lastX = e.clientX;
        state.lastY = e.clientY;
      } else if (activePointers.size === 2) {
        stageDrag = null;
        state.dragging = false;
        lastPinchDist = getPinchDist();
      }
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!activePointers.has(e.pointerId)) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointerDownPos) {
        pointerMovedPx = Math.max(pointerMovedPx, Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y));
      }
      if (activePointers.size === 2) {
        const d = getPinchDist();
        if (lastPinchDist > 10 && d > 10) {
          const ratio = lastPinchDist / d; // pinch out (bigger d) => smaller zoomScale (closer)
          if (state.sequence.length >= 2 && state.editingSeqIndex < 0) {
            state.editingSeqIndex = Math.max(0, Math.min(state.sequence.length - 1, state.activeSeqIndex));
          }
          writeAngleDelta(0, 0, null, ratio);
          onStateChange?.();
        }
        lastPinchDist = d;
        return;
      }

      if (wipeDragging) {
        const rect = canvas.getBoundingClientRect();
        state.dualCam.wipeRatio = Math.max(0.08, Math.min(0.92, (e.clientX - rect.left) / Math.max(1, rect.width)));
        return;
      }

      if (stageDrag) {
        if (stageDrag.mode === "move") {
          const dx = e.clientX - stageDrag.startClientX;
          const dy = e.clientY - stageDrag.startClientY;
          const stepRight = dx * stageDrag.metersPerPx;
          const stepFwd = -dy * stageDrag.metersPerPx * stageDrag.depthGain;
          applyPropPatch(stageDrag.uid, {
            x: stageDrag.startX + stageDrag.rightXZ[0] * stepRight + stageDrag.fwdXZ[0] * stepFwd,
            z: stageDrag.startZ + stageDrag.rightXZ[1] * stepRight + stageDrag.fwdXZ[1] * stepFwd,
          });
        } else if (stageDrag.mode === "rotate") {
          const deltaX = e.clientX - stageDrag.startClientX;
          applyPropPatch(stageDrag.uid, { rotDeg: stageDrag.startRotDeg + deltaX * 1.15 });
        }
        return;
      }

      if (!state.dragging) return;
      if (state.sequence.length >= 2 && state.editingSeqIndex < 0) {
        state.editingSeqIndex = Math.max(0, Math.min(state.sequence.length - 1, state.activeSeqIndex));
      }
      writeAngleDelta((e.clientX - state.lastX) * 0.008, (e.clientY - state.lastY) * 0.006);
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      onStateChange?.();
    });
    const endPointer = (e) => {
      const wasQuickClick = pointerDownPos && pointerMovedPx <= 5 && activePointers.size === 1 && !stageDrag;
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) lastPinchDist = 0;

      if (wipeDragging) {
        wipeDragging = false;
        onStateChange?.();
        return;
      }

      if (stageDrag) {
        stageDrag = null;
        onStateChange?.();
        return;
      }

      if (wasQuickClick && glEngine?.pickStageObject) {
        const { ndcX, ndcY } = getCanvasNdc(e.clientX, e.clientY);
        const hit = glEngine.pickStageObject(ndcX, ndcY);
        if (hit?.uid) {
          state.selectedPropId = hit.uid;
          glEngine.setProps?.(state.sceneProps, state.selectedPropId);
        }
      }

      if (activePointers.size === 1) {
        const rem = Array.from(activePointers.values())[0];
        state.dragging = true;
        state.lastX = rem.x;
        state.lastY = rem.y;
      } else if (state.dragging) {
        state.dragging = false;
        onStateChange?.();
      }
    };
    canvas.addEventListener("pointerup", endPointer);
    canvas.addEventListener("pointercancel", endPointer);
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      if (state.dualCam.enabled && state.dualCam.layout === "side") {
        const rect = canvas.getBoundingClientRect();
        const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
        switchDualSlotInternal(relX < 0.5 ? "A" : "B");
      }
      if (state.sequence.length >= 2 && state.editingSeqIndex < 0) {
        state.editingSeqIndex = Math.max(0, Math.min(state.sequence.length - 1, state.activeSeqIndex));
      }
      const cur = readAngle(getActiveAngleObj());
      writeAngleDelta(0, 0, cur.zoomScale * Math.exp(e.deltaY * 0.0012));
      onStateChange?.();
    }, { passive: false });

    let lastTs = performance.now();
    let rafId = null;
    let embedHidden = false;
    window.addEventListener("message", (ev) => {
      if (ev.origin !== window.location.origin) return;
      if (ev.data?.type === "zws-visibility") {
        embedHidden = ev.data.active === false;
        if (!embedHidden) {
          lastTs = performance.now();
          drawFrame();
        }
      }
    });
    function tick(ts) {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      if (isRecordingVideo || document.hidden || embedHidden) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      if (state.playing && !stageDrag) {
        const prevIdx = state.activeSeqIndex;
        state.t += dt * state.speed;
        let finishedLongtake = false;
        if (!state.previewSingleMove && state.sequence.length >= 2 && state.editingSeqIndex < 0) {
          const totalDur = getSequenceTiming(state.sequence).totalDuration;
          if (state.t >= totalDur) {
            state.t = totalDur;
            state.playing = false;
            finishedLongtake = true;
          }
        }
        const activeStep = state.sequence.length > 0 ? state.sequence[state.activeSeqIndex] : null;
        const activeId = (state.sequence.length >= 2 || (state.editingSeqIndex >= 0 && activeStep))
          ? (activeStep?.moveId || state.moveId)
          : state.moveId;
        // Bullet-Time slows weather particles to 0.025x Matrix ultra-slow motion (instead of dead 0x freeze)
        state.fxTime += activeId === "bullet-time" ? dt * 0.025 : dt;
        if (state.motionId !== "none") {
          glEngine?.stepMotion?.((activeId === "bullet-time" ? dt * 0.025 : dt) * state.speed);
        }
        drawFrame();
        if (state.sequence.length > 0) {
          window.dispatchEvent(new CustomEvent("cineprompt-playhead", {
            detail: {
              time: state.seqCurrentTime || 0,
              total: state.seqTotalDuration || 3.0,
              idx: state.activeSeqIndex,
              editing: state.editingSeqIndex,
            },
          }));
        }
        if (state.sequence.length >= 2 && state.editingSeqIndex < 0 && state.activeSeqIndex !== prevIdx) {
          window.dispatchEvent(new CustomEvent("cineprompt-seq-step", { detail: { index: state.activeSeqIndex } }));
        }
        if (finishedLongtake) onStateChange?.();
      } else {
        drawFrame();
      }
      rafId = requestAnimationFrame(tick);
    }
    rafId = requestAnimationFrame(tick);

    return {
      getState: () => {
        const ang = readAngle(
          state.sequence.length > 0 && state.editingSeqIndex >= 0 && state.sequence[state.editingSeqIndex]
            ? state.sequence[state.editingSeqIndex]
            : (state.sequence.length >= 2 && state.sequence[state.activeSeqIndex] ? state.sequence[state.activeSeqIndex] : state)
        );
        const timing = state.sequence.length > 0 ? getSequenceTiming(state.sequence) : { segments: [], totalDuration: 0 };
        return {
          ...state,
          dragYaw: ang.yaw,
          dragPitch: ang.pitch,
          dragZoomScale: ang.zoomScale,
          seqTotalDuration: timing.totalDuration,
          seqCurrentTime: state.seqCurrentTime || 0,
          sequence: state.sequence.map((s) => ({ duration: 3.0, transition: 0.0, ...s })),
          sceneProps: state.sceneProps.map((p) => ({ ...p })),
        };
      },
      setMove(id) {
        if (!MOVES.some((m) => m.id === id)) return;
        state.moveId = id;
        state.t = 0;
        state.previewSingleMove = state.sequence.length > 0;
        state.playing = true;
        // Keep user's custom dragged camera angle so they can test different moves from their chosen framing!
        onStateChange?.();
      },
      addToSequence(id) {
        if (!MOVES.some((m) => m.id === id)) return state.sequence;
        state.previewSingleMove = false;
        let nextT = 0;
        let nextActiveIdx = 0;
        if (state.sequence.length === 0) {
          if (state.moveId && state.moveId !== id) {
            state.sequence = [
              { moveId: state.moveId, yaw: state.dragYaw, pitch: state.dragPitch, zoomScale: state.dragZoomScale, duration: 3.0, transition: 0.0 },
              { moveId: id, yaw: state.dragYaw, pitch: state.dragPitch, zoomScale: 1.0, duration: 3.0, transition: 0.0 },
            ];
            state.editingSeqIndex = -1;
          } else {
            state.sequence = [{ moveId: id, yaw: state.dragYaw, pitch: state.dragPitch, zoomScale: state.dragZoomScale, duration: 3.0, transition: 0.0 }];
            state.editingSeqIndex = 0;
          }
        } else if (state.sequence.length < 8) {
          const prevTotal = getSequenceTiming(state.sequence).totalDuration;
          const prevStep = state.sequence[state.sequence.length - 1];
          const wasAtEnd = state.t >= prevTotal - 0.05;
          state.sequence = [
            ...state.sequence,
            {
              moveId: id,
              yaw: Number(prevStep?.yaw) || 0,
              pitch: Number(prevStep?.pitch) || 0,
              zoomScale: 1.0,
              duration: 3.0,
              transition: 0.0,
            },
          ];
          state.editingSeqIndex = -1;
          if (wasAtEnd) {
            nextT = prevTotal;
            nextActiveIdx = state.sequence.length - 1;
          }
        }
        state.moveId = id;
        state.t = nextT;
        state.activeSeqIndex = state.editingSeqIndex >= 0 ? state.editingSeqIndex : nextActiveIdx;
        state.playing = true;
        onStateChange?.();
        return state.sequence.map((s) => ({ ...s }));
      },
      MAX_SEQUENCE: 8,
      removeFromSequence(idx) {
        if (idx < 0 || idx >= state.sequence.length) return state.sequence;
        state.previewSingleMove = false;
        state.sequence = state.sequence.filter((_, i) => i !== idx);
        if (state.sequence.length === 0) {
          state.editingSeqIndex = -1;
        } else if (state.editingSeqIndex === idx) {
          state.editingSeqIndex = state.sequence.length >= 2 ? -1 : 0;
        } else if (state.editingSeqIndex > idx) {
          state.editingSeqIndex -= 1;
        }
        state.t = 0;
        state.activeSeqIndex = Math.max(0, state.editingSeqIndex);
        onStateChange?.();
        return state.sequence.map((s) => ({ ...s }));
      },
      clearSequence() {
        state.sequence = [];
        state.previewSingleMove = false;
        state.editingSeqIndex = -1;
        state.t = 0;
        state.activeSeqIndex = 0;
        onStateChange?.();
      },
      applyShowcaseLongtake(showcaseId) {
        const sc = LONGTAKE_SHOWCASES.find((s) => s.id === showcaseId);
        if (!sc) return null;
        state.subjectId = "human";
        if (glEngine) glEngine.setSubject("human");
        state.heroX = 0;
        state.heroZ = 0;
        state.heroRotDeg = 0;
        glEngine?.setHeroTransform?.({ x: 0, z: 0, rotDeg: 0 });
        state.poseId = sc.poseId || "neutral";
        state.motionId = "none";
        if (glEngine) {
          glEngine.setMotion?.("none", 0);
          glEngine.setPose(state.poseId);
        }
        state.lightId = sc.lightId || "none";
        state.baseLensMm = sc.lensMm || 35;
        state.speed = sc.speed || 1.0;
        state.atmospheres = [...(sc.atmospheres || [])];
        const nextProps = (sc.props || []).map((p) => ({ ...p, uid: `prop-${state.nextPropUid++}` }));
        state.sceneProps = nextProps;
        state.selectedPropId = null;
        glEngine?.setProps?.(state.sceneProps, null);
        state.sequence = sc.sequence.map((s) => ({ ...s }));
        state.editingSeqIndex = -1;
        state.activeSeqIndex = 0;
        state.moveId = state.sequence[0]?.moveId || state.moveId;
        state.t = 0;
        state.seqCurrentTime = 0;
        state.playing = true;
        onStateChange?.();
        return { ...sc };
      },
      focusSequenceStep(idx) {
        state.previewSingleMove = false;
        const i = Number(idx);
        if (!Number.isFinite(i) || i < 0 || i >= state.sequence.length) {
          state.editingSeqIndex = -1;
          state.activeSeqIndex = 0;
          const totalDur = state.sequence.length >= 2 ? getSequenceTiming(state.sequence).totalDuration : 0;
          if (totalDur > 0 && state.t >= totalDur - 0.02) state.t = 0;
        } else {
          state.editingSeqIndex = i;
          state.activeSeqIndex = i;
          state.moveId = state.sequence[i].moveId;
          state.t = 0;
        }
        onStateChange?.();
      },
      setSequenceStepAngle(idx, opts = {}) {
        const targetIdx = (typeof idx === "number" && idx >= 0 && idx < state.sequence.length)
          ? idx
          : state.editingSeqIndex;
        const step = state.sequence[targetIdx];
        if (!step) return;
        if (typeof opts.yaw === "number") step.yaw = opts.yaw;
        if (typeof opts.pitch === "number") step.pitch = Math.max(-0.95, Math.min(1.38, opts.pitch));
        if (typeof opts.zoomScale === "number") step.zoomScale = Math.max(0.18, Math.min(4.0, opts.zoomScale));
        state.editingSeqIndex = targetIdx;
        state.activeSeqIndex = targetIdx;
        state.moveId = step.moveId;
        onStateChange?.();
      },
      setSequenceStepTiming(idx, opts = {}) {
        const targetIdx = (typeof idx === "number" && idx >= 0 && idx < state.sequence.length)
          ? idx
          : (state.editingSeqIndex >= 0 ? state.editingSeqIndex : 0);
        const step = state.sequence[targetIdx];
        if (!step) return;
        if (typeof opts.duration === "number" && Number.isFinite(opts.duration)) {
          step.duration = Math.max(0.8, Math.min(10.0, Math.round(opts.duration * 10) / 10));
        }
        const dur = Math.max(0.8, Number(step.duration) || 3.0);
        const maxTrans = Math.min(2.0, Math.round(dur * 0.45 * 10) / 10);
        if (typeof opts.transition === "number" && Number.isFinite(opts.transition)) {
          step.transition = Math.max(0.0, Math.min(maxTrans, Math.round(opts.transition * 10) / 10));
        } else {
          step.transition = Math.max(0.0, Math.min(maxTrans, Number(step.transition ?? 0.6)));
        }
        onStateChange?.();
      },
      fitSequenceToDuration(targetTotalSec) {
        const seq = state.sequence;
        if (!Array.isArray(seq) || seq.length === 0) return 0;
        const target = Math.max(0.8 * seq.length, Math.min(10.0 * seq.length, Math.round((Number(targetTotalSec) || 8) * 10) / 10));
        const curTotal = seq.reduce((acc, s) => acc + Math.max(0.8, Number(s.duration) || 3.0), 0) || (seq.length * 3.0);
        const scaled = seq.map((s) => {
          const raw = (Math.max(0.8, Number(s.duration) || 3.0) / curTotal) * target;
          return Math.max(0.8, Math.min(10.0, Math.round(raw * 10) / 10));
        });
        let sum = Math.round(scaled.reduce((a, b) => a + b, 0) * 10) / 10;
        let diff = Math.round((target - sum) * 10) / 10;
        for (let i = scaled.length - 1; i >= 0 && Math.abs(diff) >= 0.05; i--) {
          const next = Math.max(0.8, Math.min(10.0, Math.round((scaled[i] + diff) * 10) / 10));
          diff = Math.round((diff - (next - scaled[i])) * 10) / 10;
          scaled[i] = next;
        }
        seq.forEach((step, idx) => {
          step.duration = scaled[idx];
          step.transition = 0.0;
        });
        state.t = 0;
        state.seqCurrentTime = 0;
        onStateChange?.();
        return getSequenceTiming(seq).totalDuration;
      },
      resetAllScene() {
        state.sequence = [];
        state.previewSingleMove = false;
        state.editingSeqIndex = -1;
        state.activeSeqIndex = 0;
        state.moveId = "orbit-360";
        state.subjectId = "human";
        if (glEngine) glEngine.setSubject("human");
        state.heroX = 0;
        state.heroZ = 0;
        state.heroRotDeg = 0;
        glEngine?.setHeroTransform?.({ x: 0, z: 0, rotDeg: 0 });
        state.poseId = "neutral";
        state.motionId = "none";
        if (glEngine) {
          glEngine.setMotion?.("none", 0);
          glEngine.setPose("neutral");
        }
        state.lightId = "none";
        state.expressionId = "none";
        state.baseLensMm = 35;
        state.speed = 1.0;
        state.dragYaw = 0;
        state.dragPitch = 0;
        state.dragZoomScale = 1.0;
        state.atmospheres = [];
        state.sceneProps = [];
        state.selectedPropId = null;
        glEngine?.setProps?.([], null);
        state.interactionMode = "camera";
        state.t = 0;
        state.seqCurrentTime = 0;
        state.playing = true;
        state.dualCam.enabled = false;
        state.dualCam.activeSlot = "A";
        state.dualCam.layout = "side";
        state.dualCam.wipeRatio = 0.5;
        state.dualCam.sync = false;
        state.dualCam.otherSlot = null;
        onStateChange?.();
      },
      seekSequenceTime(sec) {
        if (!state.sequence.length) return;
        state.previewSingleMove = false;
        const { segments, totalDuration } = getSequenceTiming(state.sequence);
        const clamped = Math.max(0, Math.min(totalDuration, Number(sec) || 0));
        let idx = clamped >= totalDuration - 0.0001
          ? segments.length - 1
          : segments.findIndex((s) => clamped >= s.start && clamped < s.end);
        if (idx < 0) idx = segments.length - 1;
        state.editingSeqIndex = -1;
        state.activeSeqIndex = idx;
        state.t = clamped;
        state.seqCurrentTime = clamped;
        drawFrame();
        window.dispatchEvent(new CustomEvent("cineprompt-playhead", {
          detail: { time: clamped, total: totalDuration, idx, editing: -1 },
        }));
        onStateChange?.();
      },
      describeAngleOffset,
      setLight(id) {
        state.lightId = id;
        onStateChange?.();
      },
      setSubject(id) {
        state.subjectId = id;
        if (glEngine) glEngine.setSubject(id);
        onStateChange?.();
      },
      setPose(poseId) {
        state.poseId = poseId || "neutral";
        state.motionId = "none";
        if (glEngine) {
          glEngine.setMotion?.("none", 0);
          glEngine.setPose(state.poseId);
        }
        onStateChange?.();
      },
      setMotion(motionId = "none", fadeSec = 0.35) {
        state.motionId = MOTIONS.some((m) => m.id === motionId) ? motionId : "none";
        if (glEngine) {
          if (state.motionId === "none") {
            glEngine.setMotion?.("none", fadeSec);
            glEngine.setPose(state.poseId);
          } else {
            glEngine.setMotion?.(state.motionId, fadeSec);
          }
        }
        onStateChange?.();
      },
      setAllHumanMotion(motionId = "none", fadeSec = 0.35) {
        const valid = MOTIONS.some((m) => m.id === motionId) ? motionId : "none";
        state.motionId = valid;
        if (glEngine) {
          if (valid === "none") {
            glEngine.setMotion?.("none", fadeSec);
            glEngine.setPose(state.poseId);
          } else {
            glEngine.setMotion?.(valid, fadeSec);
          }
        }
        if (Array.isArray(state.sceneProps)) {
          state.sceneProps = state.sceneProps.map((prop) => (
            prop && prop.type === "mannequin" ? { ...prop, motion: valid } : prop
          ));
          glEngine?.setProps?.(state.sceneProps, state.selectedPropId);
        }
        onStateChange?.();
        return valid;
      },
      setExpression(id) {
        state.expressionId = id;
        onStateChange?.();
      },
      setSpeed(v) {
        state.speed = Math.max(0.3, Math.min(2.5, Number(v) || 1));
        if (state.dualCam.enabled && state.dualCam.sync && state.dualCam.otherSlot) {
          state.dualCam.otherSlot.speed = state.speed;
        }
        onStateChange?.();
      },
      setLens(mm) {
        state.baseLensMm = Math.max(14, Math.min(135, Number(mm) || 35));
        onStateChange?.();
      },
      setZoomScale(scale) {
        if (state.sequence.length >= 2 && state.editingSeqIndex < 0) {
          state.editingSeqIndex = Math.max(0, Math.min(state.sequence.length - 1, state.activeSeqIndex));
        }
        writeAngleDelta(0, 0, Math.max(0.18, Math.min(4.0, Number(scale) || 1)));
        onStateChange?.();
      },
      setLang(lang) {
        state.lang = lang || "ko";
        onStateChange?.();
      },
      setAtmospheres(list) {
        state.atmospheres = Array.isArray(list) ? [...list] : [];
      },
      setCustomImage(img) {
        state.customImage = img || null;
        if (img) state.subjectId = "custom";
        else if (state.subjectId === "custom") state.subjectId = "human";
        if (glEngine) {
          glEngine.setCustomImage(img || null);
          glEngine.setSubject(state.subjectId);
        }
        onStateChange?.();
      },
      addSceneProp(type) {
        const spec = SCENE_PROPS.find((p) => p.id === type);
        if (!spec || state.sceneProps.length >= MAX_STAGE_PROPS) return null;
        const idx = state.sceneProps.length;
        const defaultSlots = [
          [1.6, 0.3, -25],
          [-1.6, 0.3, 28],
          [2.5, 1.8, -45],
          [-2.4, 1.9, 42],
          [0.2, 2.5, 12],
          [3.1, -0.4, -60],
          [-3.0, -0.4, 58],
          [1.2, 3.2, -20],
          [-1.2, 3.2, 20],
          [3.6, 1.2, -75]
        ];
        const slot = defaultSlots[idx % defaultSlots.length];
        const uid = `prop-${state.nextPropUid++}`;
        const prop = {
          uid,
          type,
          x: type === "mannequin" && idx === 0 ? 1.55 : slot[0],
          y: spec.defaultY || 0,
          z: slot[1],
          rotDeg: type === "mannequin" && idx === 0 ? -75 : slot[2],
          scale: 1.0,
          pose: type === "mannequin" ? "neutral" : undefined,
          motion: type === "mannequin" ? "none" : undefined,
        };
        state.sceneProps = [...state.sceneProps, prop];
        state.selectedPropId = uid;
        glEngine?.setProps?.(state.sceneProps, state.selectedPropId);
        onStateChange?.();
        return { ...prop };
      },
      setInteractionMode(mode) {
        state.interactionMode = (mode === "move" || mode === "rotate") ? mode : "camera";
        onStateChange?.();
      },
      updateHeroTransform(patch = {}) {
        applyHeroPatch(patch);
        onStateChange?.();
      },
      resetHeroTransform() {
        state.heroX = 0;
        state.heroZ = 0;
        state.heroRotDeg = 0;
        glEngine?.setHeroTransform?.({ x: 0, z: 0, rotDeg: 0 });
        onStateChange?.();
      },
      selectSceneProp(uid) {
        if (uid === "__hero__") {
          state.selectedPropId = "__hero__";
        } else {
          state.selectedPropId = state.sceneProps.some((p) => p.uid === uid) ? uid : null;
        }
        glEngine?.setProps?.(state.sceneProps, state.selectedPropId);
        onStateChange?.();
      },
      updateSceneProp(uid, patch = {}) {
        applyPropPatch(uid, patch);
      },
      removeSceneProp(uid) {
        if (uid === "__hero__") return;
        state.sceneProps = state.sceneProps.filter((p) => p.uid !== uid);
        if (state.selectedPropId === uid) {
          state.selectedPropId = state.sceneProps.length ? state.sceneProps[state.sceneProps.length - 1].uid : null;
        }
        glEngine?.setProps?.(state.sceneProps, state.selectedPropId);
        onStateChange?.();
      },
      clearSceneProps() {
        state.sceneProps = [];
        state.selectedPropId = null;
        glEngine?.setProps?.([], null);
        onStateChange?.();
      },
      applyScenePreset(presetId) {
        const preset = SCENE_PRESETS.find((pr) => pr.id === presetId);
        if (!preset) return;
        const nextList = preset.items.map((it) => ({
          ...it,
          uid: `prop-${state.nextPropUid++}`,
        }));
        state.sceneProps = nextList;
        state.selectedPropId = nextList.length ? nextList[0].uid : null;
        glEngine?.setProps?.(state.sceneProps, state.selectedPropId);
        onStateChange?.();
      },
      MAX_STAGE_PROPS,
      setPlaying(flag) {
        const next = Boolean(flag);
        if (next && state.sequence.length >= 2 && state.editingSeqIndex < 0) {
          const totalDur = getSequenceTiming(state.sequence).totalDuration;
          if (state.t >= totalDur - 0.02) state.t = 0;
        }
        state.playing = next;
        onStateChange?.();
        return state.playing;
      },
      togglePlay() {
        const next = !state.playing;
        if (next && state.sequence.length >= 2 && state.editingSeqIndex < 0) {
          const totalDur = getSequenceTiming(state.sequence).totalDuration;
          if (state.t >= totalDur - 0.02) state.t = 0;
        }
        state.playing = next;
        onStateChange?.();
        return state.playing;
      },
      resetView() {
        if (state.sequence.length > 0 && state.editingSeqIndex >= 0 && state.sequence[state.editingSeqIndex]) {
          const step = state.sequence[state.editingSeqIndex];
          step.yaw = 0;
          step.pitch = 0;
          step.zoomScale = 1.0;
        } else {
          state.dragYaw = 0;
          state.dragPitch = 0;
          state.dragZoomScale = 1.0;
        }
        state.t = 0;
        onStateChange?.();
      },
      getPromptParts(promptStyle = "natural") {
        const mv = MOVES.find((m) => m.id === state.moveId) || MOVES[0];
        const lt = LIGHTS.find((l) => l.id === state.lightId) || LIGHTS[0];
        const ex = EXPRESSIONS.find((e) => e.id === state.expressionId);
        const custom = describeCustomAngle();
        const locMv = window.CINEPROMPT_I18N?.tMove ? window.CINEPROMPT_I18N.tMove(mv, state.lang) : { label: mv.label, viewpoint: mv.viewpoint };

        let activeViewpoint = locMv.viewpoint;
        if (custom) activeViewpoint = `${custom.ko} → ${locMv.label}`;

        const rawMove = custom ? mv.prompt.replace(/\s*at eye level/gi, "") : mv.prompt;
        const speedAdj =
          state.speed <= 0.55 ? "ultra-slow" :
          state.speed <= 0.8 ? "slow" :
          state.speed >= 1.85 ? "rapid high-speed" :
          state.speed >= 1.35 ? "brisk" : "";

        let movePrompt = "";
        let speedWord = "";
        let lensWord = "";

        if (!state.previewSingleMove && Array.isArray(state.sequence) && state.sequence.length >= 2) {
          const { segments, totalDuration } = getSequenceTiming(state.sequence);
          const stepItems = segments
            .map((seg) => {
              const m = MOVES.find((mvItem) => mvItem.id === seg.step.moveId);
              if (!m) return null;
              const angle = describeAngleOffset(seg.step.yaw, seg.step.pitch, seg.step.zoomScale);
              return { step: seg.step, seg, m, angle };
            })
            .filter(Boolean);
          const stepLocs = stepItems.map(({ m }) => (window.CINEPROMPT_I18N?.tMove ? window.CINEPROMPT_I18N.tMove(m, state.lang) : { label: m.label, viewpoint: m.viewpoint }));
          const stepClauses = stepItems.map(({ seg, m, angle }, idx) => {
            const title = (m.prompt.split(".")[0] || m.en).trim().replace(/^A\s+/i, "");
            const moveDetail = (m.prompt.match(/Movement:\s*([^.]+)/i)?.[1] || "").trim();
            const anglePrefix = angle ? `${angle.prefixEn} ` : "";
            let cleanTitle = title.toLowerCase();
            if (anglePrefix) {
              const ap = anglePrefix.toLowerCase();
              if (ap.includes("low-angle")) cleanTitle = cleanTitle.replace(/^low-angle\s+/i, "");
              else if (ap.includes("high-angle")) cleanTitle = cleanTitle.replace(/^high-angle\s+/i, "");
              else if (ap.includes("eye-level")) cleanTitle = cleanTitle.replace(/^eye-level\s+/i, "");
            }
            const timeWindow = `${seg.start.toFixed(1)}s-${seg.end.toFixed(1)}s (${seg.duration.toFixed(1)}s)`;
            const transHint = idx < stepItems.length - 1 && seg.transition >= 0.05
              ? `, blending over the final ${seg.transition.toFixed(1)}s`
              : "";
            const body = moveDetail ? `${anglePrefix}${cleanTitle} (${moveDetail.replace(/\.$/, "")})` : `${anglePrefix}${cleanTitle}`;
            return `${body} from ${timeWindow}${transHint}`;
          });

          const seqTitle = stepLocs.map((l, i) => {
            const item = stepItems[i];
            const tag = item?.angle?.shortTag;
            const durTxt = `${item?.seg?.duration?.toFixed(1) || "3.0"}s`;
            return tag ? `${l.label}(${tag}·${durTxt})` : `${l.label}(${durTxt})`;
          }).join(" → ");
          const seqEn = `${stepItems.map(({ m }) => m.en).join(" → ")} (${totalDuration.toFixed(1)}s)`;
          const seqLabel = state.lang === "en" ? `Long-Take ${stepItems.length}-Step (${totalDuration.toFixed(1)}s)`
            : state.lang === "ja" ? `長回し ${stepItems.length}段階 (${totalDuration.toFixed(1)}s)`
            : state.lang === "zh" ? `长镜头 ${stepItems.length} 段连拍 (${totalDuration.toFixed(1)}s)`
            : `롱테이크 ${stepItems.length}단계 (총 ${totalDuration.toFixed(1)}초)`;

          const connectors = stepClauses.map((clause, i) => {
            if (i === 0) return `begins with ${clause}`;
            if (i === stepClauses.length - 1) return `and finishes with ${clause}`;
            return `then transitions into ${clause}`;
          });
          const seqSentence = `One continuous unbroken ${totalDuration.toFixed(1)}-second single-take camera shot: ${connectors.join(", ")}.`;
          movePrompt = seqSentence;

          if (promptStyle === "still") {
          // Pure still-photograph composition prompt (no video motion phrases — for Ideogram/Flux/T2I/I2I)
          const angleClause = custom
            ? custom.angleSentence.replace(/^Camera Angle:\s*/i, "Camera ")
            : "Camera positioned at eye level directly from the front relative to the subject.";
          movePrompt = `Still photograph shot on a ${state.baseLensMm}mm lens. ${angleClause}`;
          speedWord = "";
          lensWord = "";
        } else if (promptStyle === "concise") {
            movePrompt = `Continuous ${totalDuration.toFixed(1)}s single-take shot: ${stepItems.map(({ seg, m, angle }) => `${seg.start.toFixed(1)}-${seg.end.toFixed(1)}s ${angle ? `${angle.prefixEn} ` : ""}${m.en.toLowerCase()}`).join(" -> ")}${state.baseLensMm !== 35 ? `, ${state.baseLensMm}mm lens` : ""}.`;
          } else {
            if (speedAdj) speedWord = `Executed at a ${speedAdj} continuous pace.`;
            if (state.baseLensMm !== 35) lensWord = `Shot on a ${state.baseLensMm}mm cinema lens.`;
          }

          const hasAnyAngle = stepItems.some((it) => Boolean(it.angle));
          const propSummaryLong = describeScenePropsEn();
          const heroPoseObjLong = state.subjectId === "human" && state.poseId !== "neutral"
            ? POSES.find((p) => p.id === state.poseId)
            : null;
          const heroPoseWordLong = heroPoseObjLong ? `Subject pose: ${heroPoseObjLong.en}.` : "";
          return {
            move: { ...mv, id: "long-take", label: seqLabel, en: seqEn, viewpoint: seqTitle },
            light: lt,
            expression: ex,
            isCustomAngle: hasAnyAngle,
            parts: [movePrompt, heroPoseWordLong, propSummaryLong, speedWord, lensWord, ex?.prompt || "", lt?.prompt || ""].filter(Boolean)
          };
        }

        function describeScenePropsEn() {
          if (!state.sceneProps.length) return "";
          const desc = state.sceneProps.map((p) => {
            const spec = SCENE_PROPS.find((s) => s.id === p.type);
            if (!spec) return "";
            const side = p.x < -0.5 ? "on the left" : p.x > 0.5 ? "on the right" : "at the center";
            const depth = p.z < -0.5 ? "in the foreground" : p.z > 1.2 ? "in the background" : "beside the main subject";
            const air = p.type === "plane" && (Number(p.y) || 0) > 0.4 ? "flying overhead " : "";
            const pMotion = p.type === "mannequin" && p.motion && p.motion !== "none" ? MOTIONS.find((m) => m.id === p.motion) : null;
            const pPose = !pMotion && p.type === "mannequin" && p.pose && p.pose !== "neutral" ? POSES.find((x) => x.id === p.pose) : null;
            const motionTxt = pMotion ? `${pMotion.en.replace(/^Subject action:\s*/i, "")} ` : "";
            const poseTxt = pPose ? `${pPose.en} ` : "";
            let facingTxt = "";
            if (p.type === "mannequin") {
              const camA = readAngle(getActiveAngleObj());
              const camYawDeg = Math.round((camA.yaw * 180) / Math.PI);
              const propRot = Number(p.rotDeg) || 0;
              const relYaw = ((camYawDeg - propRot) % 360 + 540) % 360 - 180;
              if (Math.abs(relYaw) > 125) facingTxt = "viewed from behind facing away from the camera ";
              else if (relYaw <= -20) facingTxt = "in right-facing profile looking off-frame to the right ";
              else if (relYaw >= 20) facingTxt = "in left-facing profile looking off-frame to the left ";
            }
            return `${spec.en} (${motionTxt}${poseTxt}${facingTxt}${air}${side} ${depth})`.replace(/\(\s*/g, "").replace(/\s*\)/g, "").replace(/\s+/g, " ").trim();
          }).filter(Boolean);
          return desc.length ? `Scene Staging: ${desc.join(", ")}.` : "";
        }

        if (promptStyle === "still") {
          // Pure still-photograph composition prompt (no video motion phrases — for Ideogram/Flux/T2I/I2I)
          const angleClause = custom
            ? custom.angleSentence.replace(/^Camera Angle:\s*/i, "Camera ")
            : "Camera positioned at eye level directly from the front relative to the subject.";
          movePrompt = `Still photograph shot on a ${state.baseLensMm}mm lens. ${angleClause}`;
          speedWord = "";
          lensWord = "";
        } else if (promptStyle === "concise") {
          // Punchy 1-line I2V camera prompt (best for Kling/MiniMax/Wan/Seedance obedience)
          const titlePart = mv.prompt.split(".")[0].trim();
          const moveClause = (mv.prompt.match(/Movement:\s*([^.]+)/i)?.[1] || "").trim();
          const lead = [speedAdj, custom?.prefixEn || "", titlePart].filter(Boolean).join(" ");
          const bits = [lead];
          if (moveClause) bits.push(moveClause);
          if (state.baseLensMm !== 35) bits.push(`${state.baseLensMm}mm lens`);
          if (custom && state.dragZoomScale < 0.78) bits.push("tight close-up framing");
          else if (custom && state.dragZoomScale > 1.25) bits.push("wide establishing framing");
          movePrompt = `${bits.join(", ")}.`;
        } else if (promptStyle === "natural") {
          // Flowing natural cinematic sentences without rigid meta-labels
          const cleanedProse = rawMove
            .replace(/\b(Movement|Speed|Framing|End):\s*/gi, "")
            .replace(/\s+/g, " ")
            .trim();
          const angleClause = custom ? custom.angleSentence.replace(/^Camera Angle:\s*/i, "Camera ") : "";
          movePrompt = [custom ? `${custom.prefixEn} ${cleanedProse}` : cleanedProse, angleClause].filter(Boolean).join(" ");
          if (speedAdj) speedWord = `Captured at a ${speedAdj} cinematic pace.`;
          if (state.baseLensMm !== 35) lensWord = `Shot on a ${state.baseLensMm}mm cinema lens.`;
        } else {
          // Detailed structured breakdown (Movement / Speed / Framing / End)
          movePrompt = custom ? `${custom.prefixEn} ${rawMove} ${custom.angleSentence}` : mv.prompt;
          if (state.speed <= 0.55) speedWord = "Pace: ultra-slow dreamy cinematic pace.";
          else if (state.speed <= 0.8) speedWord = "Pace: slow controlled deliberate pace.";
          else if (state.speed >= 1.85) speedWord = "Pace: rapid high-speed kinetic motion.";
          else if (state.speed >= 1.35) speedWord = "Pace: brisk energetic pace.";
          if (state.baseLensMm !== 35) lensWord = `Lens: ${state.baseLensMm}mm cinema focal length.`;
        }

        function describeFaceGazeEn(isStill = false) {
          if (state.subjectId !== "human") return "";
          const a = readAngle(getActiveAngleObj());
          const yawDeg = Math.round((a.yaw * 180) / Math.PI);
          const pitchDeg = Math.round((a.pitch * 180) / Math.PI);
          const absYaw = Math.abs(yawDeg);
          if (absYaw > 125) {
            return "Subject gaze: viewed strictly from behind, only the back of the head visible, face completely turned away from the camera, do not turn head toward camera.";
          }
          if (absYaw > 25) {
            const offDir = yawDeg < 0 ? "to the right" : "to the left";
            if (isStill) {
              return `Subject gaze: strict side/three-quarter profile facing and looking far off-frame ${offDir}, head turned completely away from the camera, zero eye contact.`;
            }
            return `Subject gaze: head level facing forward and looking off-frame ${offDir} in the body's natural direction (three-quarter/profile view), not looking at the camera, zero eye contact.`;
          }
          if (Math.abs(pitchDeg) >= 16) {
            return "Subject gaze: head level looking straight ahead horizontally along the ground plane, not looking up or down at the camera, zero eye contact.";
          }
          return "Subject gaze: head level facing straight ahead naturally along the 3D orientation, not staring directly into the camera.";
        }

        const heroMotionObj = state.subjectId === "human" && state.motionId !== "none"
          ? MOTIONS.find((m) => m.id === state.motionId)
          : null;
        const heroPoseObj = !heroMotionObj && state.subjectId === "human" && state.poseId !== "neutral"
          ? POSES.find((p) => p.id === state.poseId)
          : null;
        const heroPoseWord = heroMotionObj?.en
          ? `${heroMotionObj.en}.`
          : (heroPoseObj ? `Subject pose: ${heroPoseObj.en}.` : "");
        const gazeWord = describeFaceGazeEn(promptStyle === "still");

        return {
          move: { ...mv, label: locMv.label, viewpoint: activeViewpoint },
          light: lt,
          expression: ex,
          isCustomAngle: Boolean(custom),
          parts: [movePrompt, heroPoseWord, gazeWord, describeScenePropsEn(), speedWord, lensWord, ex?.prompt || "", lt?.prompt || ""].filter(Boolean)
        };
      },
      async exportCleanFramePng({ aspect = "16:9" } = {}) {
        const outW = aspect === "9:16" ? 720 : 1280;
        const outH = aspect === "9:16" ? 1280 : 720;
        const prevW = canvas.width;
        const prevH = canvas.height;
        const activeGlCanvas = glEngine?.getCanvas?.() || null;
        const prevGlW = activeGlCanvas ? activeGlCanvas.width : prevW;
        const prevGlH = activeGlCanvas ? activeGlCanvas.height : prevH;
        const prevPixelRatio = glEngine?.getPixelRatio ? glEngine.getPixelRatio() : 1;

        const outCanvas = document.createElement("canvas");
        outCanvas.width = outW;
        outCanvas.height = outH;
        const outCtx = outCanvas.getContext("2d");

        glEngine?.setExportMode?.(true);
        try {
          canvas.width = outW;
          canvas.height = outH;
          if (glEngine?.setRenderSize) glEngine.setRenderSize(outW, outH, 1);
          drawFrame(true);
          outCtx.clearRect(0, 0, outW, outH);
          if (glEngine?.getCanvas) {
            outCtx.drawImage(glEngine.getCanvas(), 0, 0, outW, outH);
          }
          outCtx.drawImage(canvas, 0, 0, outW, outH);
          const blob = await new Promise((resolve) => outCanvas.toBlob(resolve, "image/png"));
          const filename = `camera-composition-${outW}x${outH}.png`;
          return { blob, filename, width: outW, height: outH };
        } finally {
          glEngine?.setExportMode?.(false);
          glEngine?.setProps?.(state.sceneProps, state.selectedPropId);
          canvas.width = prevW;
          canvas.height = prevH;
          if (glEngine?.setRenderSize) glEngine.setRenderSize(prevGlW, prevGlH, prevPixelRatio);
          drawFrame(false);
        }
      },
      async exportDepthMapPng({ aspect = "16:9", brightness = 1, invert = false } = {}) {
        if (!glEngine?.renderDepthMap) throw new Error("3D WebGL 엔진이 아직 준비되지 않았습니다.");
        const outW = aspect === "9:16" ? 720 : 1280;
        const outH = aspect === "9:16" ? 1280 : 720;
        const pose = computeCameraPose(state.t);
        const outCanvas = glEngine.renderDepthMap(pose, outW, outH, brightness, invert);
        const blob = await new Promise((resolve) => outCanvas.toBlob(resolve, "image/png"));
        const dataUrl = outCanvas.toDataURL("image/png");
        drawFrame(false);
        return { blob, dataUrl, filename: `controlnet-depth-${outW}x${outH}.png`, width: outW, height: outH };
      },
      async exportOpenPosePng({ aspect = "16:9" } = {}) {
        if (!glEngine?.renderOpenPoseMap) throw new Error("3D WebGL 엔진이 아직 준비되지 않았습니다.");
        const outW = aspect === "9:16" ? 720 : 1280;
        const outH = aspect === "9:16" ? 1280 : 720;
        const pose = computeCameraPose(state.t);
        const outCanvas = glEngine.renderOpenPoseMap(pose, outW, outH);
        const blob = await new Promise((resolve) => outCanvas.toBlob(resolve, "image/png"));
        const dataUrl = outCanvas.toDataURL("image/png");
        drawFrame(false);
        return { blob, dataUrl, filename: `controlnet-openpose-${outW}x${outH}.png`, width: outW, height: outH };
      },
      async exportPrevisVideo({ aspect = "16:9", durationSec = 5, onProgress } = {}) {
        if (isRecordingVideo) return null;
        const hasWebCodecs = typeof VideoEncoder !== "undefined" && typeof VideoFrame !== "undefined";
        const hasMediaRecorder = typeof MediaRecorder !== "undefined" && typeof HTMLCanvasElement.prototype.captureStream === "function";
        if (!hasWebCodecs && !hasMediaRecorder) {
          throw new Error("이 브라우저는 영상 녹화를 지원하지 않습니다 (최신 Chrome/Edge 권장)");
        }

        const outW = aspect === "9:16" ? 720 : 1280;
        const outH = aspect === "9:16" ? 1280 : 720;
        const fps = 30;
        const rawDur = durationSec === "timeline" && state.sequence.length >= 2
          ? getSequenceTiming(state.sequence).totalDuration
          : (Number(durationSec) || 5);
        const dur = Math.max(2, Math.min(24, rawDur));
        const totalFrames = Math.max(60, Math.round(dur * fps));
        const frameIntervalMs = 1000 / fps;

        const prevW = canvas.width;
        const prevH = canvas.height;
        const activeGlCanvas = glEngine?.getCanvas?.() || null;
        const prevGlW = activeGlCanvas ? activeGlCanvas.width : prevW;
        const prevGlH = activeGlCanvas ? activeGlCanvas.height : prevH;
        const prevPixelRatio = glEngine?.getPixelRatio ? glEngine.getPixelRatio() : 1;
        const prevT = state.t;
        const prevFxTime = state.fxTime;
        const prevEditingIdx = state.editingSeqIndex;

        isRecordingVideo = true;
        glEngine?.setExportMode?.(true);
        if (state.sequence.length >= 2) {
          state.editingSeqIndex = -1;
        }
        const outCanvas = document.createElement("canvas");
        outCanvas.width = outW;
        outCanvas.height = outH;
        const outCtx = outCanvas.getContext("2d");

        try {
          canvas.width = outW;
          canvas.height = outH;
          if (glEngine?.setRenderSize) glEngine.setRenderSize(outW, outH, 1);

          let fxSim = 0;
          const renderPrevisStep = (i) => {
            state.exportPhaseNorm = i / Math.max(1, totalFrames - 1);
            state.t = i / totalFrames;
            state.fxTime = fxSim;
            const curSeqId = state.sequence.length >= 2 ? (state.sequence[state.activeSeqIndex]?.moveId || state.moveId) : state.moveId;
            const simDt = curSeqId === "bullet-time" ? (1 / fps) * 0.025 : (1 / fps);
            fxSim += simDt;
            if (state.motionId !== "none") {
              glEngine?.stepMotion?.(simDt * state.speed);
            }

            drawFrame(true);
            outCtx.clearRect(0, 0, outW, outH);
            if (glEngine?.getCanvas) {
              outCtx.drawImage(glEngine.getCanvas(), 0, 0, outW, outH);
            }
            outCtx.drawImage(canvas, 0, 0, outW, outH);
            return outCanvas;
          };

          let blob = null;
          let ext = "mp4";

          if (hasWebCodecs) {
            try {
              const { encodeCanvasFramesToMp4 } = await import("/js/fast-mp4.js");
              const fast = await encodeCanvasFramesToMp4({
                width: outW,
                height: outH,
                fps,
                bitrate: 8_000_000,
                totalFrames,
                renderFrame: (i) => renderPrevisStep(i),
                onProgress: (pct) => onProgress?.(pct),
              });
              if (fast?.blob) {
                blob = fast.blob;
                ext = "mp4";
                onProgress?.(100);
              }
            } catch {
              fxSim = 0;
            }
          }

          if (!blob) {
            if (!hasMediaRecorder) {
              throw new Error("이 브라우저는 영상 녹화를 지원하지 않습니다 (최신 Chrome/Edge 권장)");
            }
            const candidates = [
              "video/mp4;codecs=avc1.42E01E",
              "video/mp4;codecs=avc1",
              "video/mp4",
              "video/webm;codecs=vp9",
              "video/webm;codecs=vp8",
              "video/webm",
            ];
            const mimeType = candidates.find((m) => {
              try { return MediaRecorder.isTypeSupported(m); } catch { return false; }
            });
            if (!mimeType) throw new Error("지원하는 영상 코덱을 찾지 못했습니다");

            fxSim = 0;
            const stream = outCanvas.captureStream(fps);
            const chunks = [];
            const recorder = new MediaRecorder(stream, {
              mimeType,
              videoBitsPerSecond: 8_000_000,
            });
            recorder.ondataavailable = (ev) => {
              if (ev.data && ev.data.size > 0) chunks.push(ev.data);
            };
            const stopped = new Promise((resolve, reject) => {
              recorder.onstop = resolve;
              recorder.onerror = (ev) => reject(ev.error || new Error("MediaRecorder error"));
            });

            recorder.start();
            const t0 = performance.now();
            for (let i = 0; i < totalFrames; i += 1) {
              renderPrevisStep(i);
              if (onProgress && (i % 4 === 0 || i === totalFrames - 1)) {
                onProgress(Math.min(100, Math.round(((i + 1) / totalFrames) * 100)));
              }
              const targetTime = t0 + (i + 1) * frameIntervalMs;
              const waitMs = Math.max(0, targetTime - performance.now());
              await new Promise((r) => setTimeout(r, waitMs));
            }

            recorder.stop();
            await stopped;
            stream.getTracks().forEach((tr) => tr.stop());

            blob = new Blob(chunks, { type: mimeType.split(";")[0] });
            ext = mimeType.includes("mp4") ? "mp4" : "webm";
          }

          const safeMove = state.sequence.length >= 2
            ? `longtake-${state.sequence.length}step`
            : String(state.moveId || "orbit").replace(/[^a-z0-9_-]/gi, "-");
          const filename = `camera-previs-${safeMove}-${outW}x${outH}.${ext}`;
          return { blob, ext, filename, frames: totalFrames, sizeKb: Math.max(1, Math.round(blob.size / 1024)) };
        } finally {
          state.exportPhaseNorm = null;
          state.editingSeqIndex = prevEditingIdx;
          glEngine?.setExportMode?.(false);
          glEngine?.setProps?.(state.sceneProps, state.selectedPropId);
          canvas.width = prevW;
          canvas.height = prevH;
          if (glEngine?.setRenderSize) glEngine.setRenderSize(prevGlW, prevGlH, prevPixelRatio);
          state.t = prevT;
          state.fxTime = prevFxTime;
          isRecordingVideo = false;
          drawFrame(false);
        }
      },
      getDualState() {
        const active = captureActiveCameraSlot();
        const other = state.dualCam.otherSlot ? { ...state.dualCam.otherSlot } : { ...active };
        const slotA = state.dualCam.activeSlot === "A" ? active : other;
        const slotB = state.dualCam.activeSlot === "B" ? active : other;
        return {
          enabled: Boolean(state.dualCam.enabled),
          activeSlot: state.dualCam.activeSlot || "A",
          layout: state.dualCam.layout || "side",
          wipeRatio: Number(state.dualCam.wipeRatio) || 0.5,
          sync: Boolean(state.dualCam.sync),
          slotA,
          slotB
        };
      },
      setDualCompare(enabled) {
        const next = Boolean(enabled);
        if (next === state.dualCam.enabled) return;
        state.dualCam.enabled = next;
        if (next) {
          // Exit sequence edit conflict cleanly so A/B compares standalone shots
          if (!state.dualCam.otherSlot) {
            const cur = captureActiveCameraSlot();
            // Create a naturally contrasting B angle so user immediately sees 2 different cuts!
            state.dualCam.otherSlot = {
              ...cur,
              dragYaw: cur.dragYaw + 0.72,
              dragPitch: Math.max(-0.5, Math.min(0.85, cur.dragPitch + 0.14)),
              dragZoomScale: Math.max(0.45, Math.min(2.2, cur.dragZoomScale * 0.82)),
              baseLensMm: cur.baseLensMm === 35 ? 85 : cur.baseLensMm
            };
          }
          state.dualCam.activeSlot = "A";
        }
        onStateChange?.();
      },
      setDualActiveSlot(slot) {
        if (!state.dualCam.enabled) return;
        if (switchDualSlotInternal(slot)) {
          onStateChange?.();
        }
      },
      setDualLayout(layout) {
        state.dualCam.layout = layout === "wipe" ? "wipe" : "side";
        onStateChange?.();
      },
      setDualSync(enabled) {
        const next = Boolean(enabled);
        state.dualCam.sync = next;
        if (next && state.dualCam.otherSlot) {
          state.dualCam.otherSlot.speed = state.speed;
          state.t = 0;
        }
        onStateChange?.();
      },
      syncDualAngle() {
        if (!state.dualCam.enabled || !state.dualCam.otherSlot) return;
        state.dualCam.otherSlot.dragYaw = Number(state.dragYaw) || 0;
        state.dualCam.otherSlot.dragPitch = Number(state.dragPitch) || 0;
        state.dualCam.otherSlot.dragZoomScale = Number(state.dragZoomScale) || 1.0;
        state.dualCam.otherSlot.speed = Number(state.speed) || 1.0;
        state.t = 0;
        onStateChange?.();
      },
      copyDualSlot(fromSlot = "A") {
        if (!state.dualCam.enabled) return;
        const src = fromSlot === "B" ? "B" : "A";
        const active = captureActiveCameraSlot();
        if (state.dualCam.activeSlot === src) {
          state.dualCam.otherSlot = { ...active };
        } else if (state.dualCam.otherSlot) {
          applyCameraSlot(state.dualCam.otherSlot);
        }
        onStateChange?.();
      },
      swapDualSlots() {
        if (!state.dualCam.enabled || !state.dualCam.otherSlot) return;
        const active = captureActiveCameraSlot();
        const other = { ...state.dualCam.otherSlot };
        state.dualCam.otherSlot = active;
        applyCameraSlot(other);
        onStateChange?.();
      },
      commitDualSlot(slot) {
        if (!state.dualCam.enabled) return;
        const target = slot === "B" ? "B" : "A";
        if (state.dualCam.activeSlot !== target && state.dualCam.otherSlot) {
          applyCameraSlot(state.dualCam.otherSlot);
        }
        state.dualCam.enabled = false;
        state.dualCam.activeSlot = "A";
        onStateChange?.();
      },
      exportSnapshot() {
        return {
          version: 1,
          moveId: state.moveId,
          dragYaw: Number(state.dragYaw) || 0,
          dragPitch: Number(state.dragPitch) || 0,
          dragZoomScale: Number(state.dragZoomScale) || 1.0,
          baseLensMm: Number(state.baseLensMm) || 35,
          speed: Number(state.speed) || 1.0,
          lightId: state.lightId || "none",
          subjectId: state.subjectId || "human",
          expressionId: state.expressionId || "none",
          poseId: state.poseId || "neutral",
          motionId: state.motionId || "none",
          heroX: Number(state.heroX) || 0,
          heroZ: Number(state.heroZ) || 0,
          heroRotDeg: Number(state.heroRotDeg) || 0,
          atmospheres: Array.isArray(state.atmospheres) ? [...state.atmospheres] : [],
          sceneProps: Array.isArray(state.sceneProps) ? state.sceneProps.map((p) => ({ ...p })) : [],
          sequence: Array.isArray(state.sequence) ? state.sequence.map((s) => ({ ...s })) : []
        };
      },
      applySnapshot(snap, { cameraOnly = false, project = null } = {}) {
        if (!snap || typeof snap !== "object") return;
        applyCameraSlot(snap);
        if (!cameraOnly) {
          if (snap.lightId && LIGHTS.some((l) => l.id === snap.lightId)) state.lightId = snap.lightId;
          if (snap.expressionId && EXPRESSIONS.some((e) => e.id === snap.expressionId)) state.expressionId = snap.expressionId;
          if (snap.subjectId && SUBJECTS.some((s) => s.id === snap.subjectId)) {
            state.subjectId = snap.subjectId;
            if (glEngine) glEngine.setSubject(state.subjectId);
          }
          state.heroX = Number(snap.heroX) || 0;
          state.heroZ = Number(snap.heroZ) || 0;
          state.heroRotDeg = Number(snap.heroRotDeg) || 0;
          glEngine?.setHeroTransform?.({ x: state.heroX, z: state.heroZ, rotDeg: state.heroRotDeg });
          state.poseId = snap.poseId && POSES.some((p) => p.id === snap.poseId) ? snap.poseId : "neutral";
          state.motionId = snap.motionId && MOTIONS.some((m) => m.id === snap.motionId) ? snap.motionId : "none";
          if (glEngine) {
            if (state.motionId === "none") {
              glEngine.setMotion?.("none", 0);
              glEngine.setPose(state.poseId);
            } else {
              glEngine.setMotion?.(state.motionId, 0.2);
            }
          }
          state.atmospheres = Array.isArray(snap.atmospheres) ? [...snap.atmospheres] : [];
          if (Array.isArray(snap.sceneProps)) {
            state.sceneProps = snap.sceneProps.slice(0, MAX_STAGE_PROPS).map((p, idx) => ({
              uid: project ? `prop-${state.nextPropUid++}` : p.uid || `p_${Date.now()}_${idx}`,
              type: p.type,
              x: Number(p.x) || 0,
              y: Number(p.y) || 0,
              z: Number(p.z) || 0,
              rotDeg: Number(p.rotDeg) || 0,
              scale: Number(p.scale) || 1,
              pose: p.pose || "neutral",
              motion: p.motion || "none"
            }));
            state.selectedPropId = null;
            glEngine?.setProps?.(state.sceneProps, null);
          }
          if (Array.isArray(snap.sequence)) {
            state.sequence = snap.sequence.slice(0, 8).map((s) => ({
              moveId: s.moveId,
              yaw: Number(s.yaw) || 0,
              pitch: Number(s.pitch) || 0,
              zoomScale: Number(s.zoomScale) || 1.0,
              duration: Number(s.duration) || 3.0,
              transition: Number(s.transition) || 0.0
            }));
            state.editingSeqIndex = state.sequence.length === 1 ? 0 : -1;
            state.activeSeqIndex = 0;
            state.previewSingleMove = false;
          }
        }
        state.t = 0;
        if (project) {
          state.t = project.time;
          state.playing = false;
          state.editingSeqIndex = project.editing;
          state.previewSingleMove = project.single;
          state.dualCam = project.dual;
        }
        onStateChange?.();
      },
      captureCompositePngDataUrl() {
        drawFrame(false);
        const w = canvas.width || 960;
        const h = canvas.height || 540;
        const out = document.createElement("canvas");
        out.width = w;
        out.height = h;
        const octx = out.getContext("2d");
        octx.fillStyle = "#111215";
        octx.fillRect(0, 0, w, h);
        const glCanvas = glEngine?.getCanvas?.();
        if (glCanvas && glCanvas.width > 0 && glCanvas.height > 0) {
          try { octx.drawImage(glCanvas, 0, 0, w, h); } catch {}
        }
        try { octx.drawImage(canvas, 0, 0, w, h); } catch {}
        return out.toDataURL("image/png");
      },
      buildPromptForSnapshot(snap) {
        if (!snap || typeof snap !== "object") return "";
        const mv = MOVES.find((m) => m.id === snap.moveId) || MOVES[0];
        const mm = Math.round(Number(snap.baseLensMm) || 35);
        const ang = describeAngleOffset(Number(snap.dragYaw) || 0, Number(snap.dragPitch) || 0, Number(snap.dragZoomScale) || 1.0);
        const ensureDot = (s) => {
          const t = String(s || "").trim();
          return !t ? "" : /[.!?]$/.test(t) ? t : `${t}.`;
        };
        const parts = [];
        if (ang?.promptEn) parts.push(ensureDot(ang.promptEn));
        if (mv?.en) parts.push(ensureDot(mv.en));
        if (mm !== 35) parts.push(`Shot on a ${mm}mm cinema lens.`);
        const light = LIGHTS.find((l) => l.id === snap.lightId);
        if (light && light.id !== "none" && light.en) parts.push(ensureDot(light.en));
        return parts.filter(Boolean).join(" ");
      },
      destroy() {
        if (rafId) cancelAnimationFrame(rafId);
      }
    };
  }

  window.CINEPROMPT_STUDIO3D = {
    MOVES,
    LIGHTS,
    EXPRESSIONS,
    SUBJECTS,
    POSES,
    MOTIONS,
    SCENE_PROPS,
    SCENE_PRESETS,
    LONGTAKE_SHOWCASES,
    create: createStudio3D
  };
})();
