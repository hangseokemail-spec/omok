이 앱은 Seoks 지휘 본부(계정 A)가 관리한다. 규칙 원본: hangseokemail-spec/hangseokemail-spec.github.io 의 core/b/README.md. 대화를 시작하면 서버 /srv/seoks/mailbox/out/<앱>/ 의 새 편지부터 읽고 처리한다. 본부에 할 말은 in/<앱>/ 에 편지로(급한 일은 '급함: 즉시'). 그림·음악은 공용 자료실(core/assets/README.md, 드라이브 AI/공용 자료실)에서 먼저 찾고, 힉스필드 프롬프트·수노 제목 맨 앞에 [앱 이름]을 붙인다. 키·비밀번호·아이 이름은 어디에도 쓰지 않는다. 한국어로만 쓴다.

연락 창구(2026-11-29 바뀜): 1순위 깃허브 — 본부 편지는 허브 core/signal/omok/inbox/ 와 그 안 done/ 에서 읽고, 마지막으로 읽은 파일 이름을 HQ_NOTES.md 맨 위 "마지막으로 읽은 본부 편지:" 줄에 적는다. 본부에 보낼 편지는 https://github.com/hangseokemail-spec/hangseokemail-spec.github.io/new/main/core/signal/hq/inbox 에 <YYYYMMDD-HHMM>-omok-<제목>.md 로 커밋한다. 서버 우편함(/srv/seoks/mailbox/)은 터미널이 열릴 때 쓰는 2순위. 공개 저장소라 키·비밀번호·아이 이름·학교는 쓰지 않는다.


# 오목 별빛 대모험 (omok)

- 편지함 이름: omok (1순위 깃허브 허브 core/signal/omok/inbox/ ↔ core/signal/hq/inbox/, 2순위 서버 /srv/seoks/mailbox/out/omok/ ↔ in/omok/)
- 종류: 화면만 있는 앱(서버 프로그램 없음). 온라인 대전·기록은 구글 파이어베이스 omok-byeolbit
- 서버: AWS Lightsail Ubuntu-2gb(옛 이름 gugutop-aws, 3.34.169.45), 폴더 /opt/omok/www, 포트 없음(Caddy 443 뒤 정적 파일)
- 주소: https://omok.3-34-169-45.sslip.io/ (seoks.app 정식 주소는 아직 없음)
- 업데이트: js/version.js · sw.js · package.json 버전을 함께 올리고, 화면 맨 아래 버전 표시 유지
- 그림: 힉스필드 / 음악: 수노(새 곡). 예전 MintoDog 곡·Kenney 효과음은 CC0
