export const FRIENDS = [
  { id: 'rabbit', name: '토끼 모모', level: 1, text: '수박 튜브를 타는 물놀이 대장' },
  { id: 'chick', name: '병아리 삐약', level: 2, text: '물장구가 신나는 작은 친구' },
  { id: 'cat', name: '고양이 나비', level: 3, text: '딸기 튜브에서 느긋한 낮잠' },
  { id: 'hen', name: '닭 꼬꼬', level: 5, text: '친구들의 소풍을 챙겨요' },
  { id: 'prince', name: '정원의 왕자', level: 8, text: '풀장 옆에서 피크닉을 준비해요' },
  { id: 'princess', name: '정원의 공주', level: 10, text: '꽃향기가 나는 정원을 좋아해요' },
] as const;
export const SHOP_CATEGORIES = [
 {id:'float',name:'물놀이 튜브'}, {id:'nature',name:'꽃과 나무'}, {id:'furniture',name:'쉬어 가는 자리'}, {id:'play',name:'놀이시설'},
] as const;
export type ShopCategory = typeof SHOP_CATEGORIES[number]['id'];
export const DECOR = [
 {id:'flower',name:'분홍 데이지',cost:30,level:0,art:'flower',category:'nature',text:'물가에 피어나는 작은 꽃'},
 {id:'lily',name:'연꽃 잎',cost:40,level:0,art:'lily',category:'nature',text:'연못 위에 동동 띄워요'},
 {id:'stool',name:'나무 의자',cost:60,level:1,art:'stool',category:'furniture',text:'쉬어 가는 자리를 만들어요'},
 {id:'melonFloat',name:'수박 튜브',cost:80,level:2,art:'melonFloat',category:'float',text:'초록 껍질과 달콤한 분홍빛'},
 {id:'berryFloat',name:'딸기 튜브',cost:80,level:3,art:'berryFloat',category:'float',text:'나비가 제일 좋아하는 튜브'},
 {id:'grapeFloat',name:'포도 튜브',cost:95,level:4,art:'grapeFloat',category:'float',text:'보랏빛 동그란 물놀이 친구'},
 {id:'parasol',name:'레몬 파라솔',cost:120,level:5,art:'parasol',category:'furniture',text:'햇볕을 가려 주는 노란 그늘'},
 {id:'lantern',name:'별빛 등불',cost:140,level:8,art:'lantern',category:'furniture',text:'저녁 정원을 밝혀요'},
 {id:'arch',name:'꽃 아치',cost:160,level:10,art:'arch',category:'furniture',text:'공주와 함께 걷는 꽃길'},
 {id:'slide',name:'워터 슬라이드',cost:200,level:12,art:'slide',category:'play',text:'첨벙! 물로 이어지는 미끄럼틀'},
 {id:'plumFloat',name:'자두 튜브',cost:110,level:0,art:'plumFloat',category:'float',text:'통통한 자두를 닮은 보랏빛'},
 {id:'lemonFloat',name:'레몬 튜브',cost:120,level:0,art:'lemonFloat',category:'float',text:'한 조각의 햇살을 띄워요'},
 {id:'peachFloat',name:'복숭아 튜브',cost:140,level:0,art:'peachFloat',category:'float',text:'복숭아빛으로 물드는 오후'},
 {id:'starFloat',name:'별사탕 튜브',cost:240,level:0,art:'starFloat',category:'float',text:'다섯 갈래 별을 타고 동동'},
 {id:'cloudFloat',name:'구름 튜브',cost:280,level:0,art:'cloudFloat',category:'float',text:'구름 한 조각을 빌려 왔어요'},
 {id:'flowerFloat',name:'꽃잎 튜브',cost:260,level:0,art:'flowerFloat',category:'float',text:'물 위에 커다란 꽃이 피었어요'},
 {id:'duckFloat',name:'오리 튜브',cost:180,level:0,art:'duckFloat',category:'float',text:'작은 오리와 나란히 둥실'},
 {id:'donutFloat',name:'도넛 튜브',cost:220,level:0,art:'donutFloat',category:'float',text:'달콤한 초콜릿 무늬의 튜브'},
 {id:'boatFloat',name:'돛단배 튜브',cost:420,level:0,art:'boatFloat',category:'float',text:'작은 깃발을 달고 출발해요'},
 {id:'sunflower',name:'해바라기 화분',cost:90,level:0,art:'sunflower',category:'nature',text:'언제나 햇살을 바라보는 꽃'},
 {id:'tulips',name:'튤립 바구니',cost:120,level:0,art:'tulips',category:'nature',text:'세 송이 튤립의 작은 인사'},
 {id:'lavender',name:'라벤더 화단',cost:160,level:0,art:'lavender',category:'nature',text:'보랏빛 향기로 채우는 물가'},
 {id:'hydrangea',name:'수국 화분',cost:220,level:0,art:'hydrangea',category:'nature',text:'포슬포슬한 파란 꽃송이'},
 {id:'roseBush',name:'장미 덤불',cost:280,level:0,art:'roseBush',category:'nature',text:'오래 머물고 싶은 장미 정원'},
 {id:'palmTree',name:'작은 야자수',cost:380,level:0,art:'palmTree',category:'nature',text:'우리 수영장에도 여름 그늘'},
 {id:'lemonTree',name:'레몬 나무',cost:420,level:0,art:'lemonTree',category:'nature',text:'노란 레몬이 주렁주렁'},
 {id:'berryPlanter',name:'딸기 텃밭',cost:320,level:0,art:'berryPlanter',category:'nature',text:'물놀이 뒤에 들르는 작은 밭'},
 {id:'pebbles',name:'물가 조약돌',cost:60,level:0,art:'pebbles',category:'nature',text:'동글동글한 돌을 놓아 보세요'},
 {id:'hedge',name:'둥근 울타리',cost:150,level:0,art:'hedge',category:'nature',text:'친구들의 자리를 나눠 주는 초록빛'},
 {id:'sunbed',name:'낮잠 선베드',cost:260,level:0,art:'sunbed',category:'furniture',text:'수건을 펴고 잠깐 쉬어요'},
 {id:'picnicTable',name:'피크닉 테이블',cost:360,level:0,art:'picnicTable',category:'furniture',text:'친구들과 간식을 나누는 자리'},
 {id:'hammock',name:'달빛 해먹',cost:540,level:0,art:'hammock',category:'furniture',text:'살랑이는 바람에 몸을 맡겨요'},
 {id:'bench',name:'민트 벤치',cost:180,level:0,art:'bench',category:'furniture',text:'둘이 나란히 앉을 수 있어요'},
 {id:'teaCart',name:'딸기 티 카트',cost:460,level:0,art:'teaCart',category:'furniture',text:'차와 케이크를 싣고 왔어요'},
 {id:'mailbox',name:'토끼 우편함',cost:220,level:0,art:'mailbox',category:'furniture',text:'오늘도 초대장이 기다려요'},
 {id:'canopy',name:'줄무늬 캐노피',cost:650,level:0,art:'canopy',category:'furniture',text:'소풍 자리에 커다란 그늘을 드려요'},
 {id:'royalGazebo',name:'왕관 정자',cost:1200,level:0,art:'royalGazebo',category:'furniture',text:'왕자와 공주를 위한 작은 휴게실'},
 {id:'poolLadder',name:'안전 수영장 계단',cost:120,level:0,art:'poolLadder',category:'play',text:'차근차근 물로 내려가요'},
 {id:'divingBoard',name:'점프 다이빙대',cost:280,level:0,art:'divingBoard',category:'play',text:'하나, 둘, 셋! 풍덩'},
 {id:'fountain',name:'별빛 분수',cost:750,level:0,art:'fountain',category:'play',text:'반짝이는 물줄기를 모았어요'},
 {id:'waterWheel',name:'물레방아',cost:680,level:0,art:'waterWheel',category:'play',text:'졸졸 흐르는 물의 작은 바퀴'},
 {id:'footbridge',name:'무지개 다리',cost:560,level:0,art:'footbridge',category:'play',text:'물 위를 건너 친구에게 가요'},
 {id:'seesaw',name:'둘이 타는 시소',cost:380,level:0,art:'seesaw',category:'play',text:'올라갔다 내려갔다, 번갈아 타요'},
 {id:'rockingHorse',name:'흔들 목마',cost:340,level:0,art:'rockingHorse',category:'play',text:'작은 모험을 떠나는 말 한 마리'},
 {id:'sandcastle',name:'모래성',cost:240,level:0,art:'sandcastle',category:'play',text:'왕자의 깃발을 꽂아 두었어요'},
 {id:'beachBall',name:'비치볼',cost:70,level:0,art:'beachBall',category:'play',text:'통통 튀는 물놀이 공'},
 {id:'surfboard',name:'딸기 서핑보드',cost:300,level:0,art:'surfboard',category:'play',text:'우리 수영장의 작은 파도를 타요'},
 {id:'waterfall',name:'무지개 폭포',cost:1500,level:0,art:'waterfall',category:'play',text:'가장 넓은 자리에 놓고 싶은 물놀이 쉼터'},
 ...FRIENDS.map(f=>({id:f.id,name:f.name,cost:0,level:f.level,art:f.id,category:'friends' as const,text:f.text})),
] as const;
export type DecorId=typeof DECOR[number]['id'];
export const DECOR_IDS:readonly string[]=DECOR.map(d=>d.id);
export const STAR_GIFT_STEP=15;
export const STAR_GIFTS:{at:number;id:DecorId}[]=[
 {at:15,id:'duckFloat'},{at:30,id:'flowerFloat'},{at:45,id:'hammock'},{at:60,id:'canopy'},{at:75,id:'fountain'},{at:90,id:'waterfall'},
];
// Preserve the gifts earned under versions 1 and 2 when migrating an existing garden.
export const LEGACY_STAGE_GIFTS:Record<number,DecorId>={1:'flower',2:'melonFloat',3:'berryFloat',5:'parasol',8:'lantern',10:'arch',12:'slide'};
export const LEGACY_STAR_GIFTS:{at:number;id:DecorId}[]=[{at:10,id:'flower'},{at:30,id:'grapeFloat'},{at:60,id:'arch'},{at:90,id:'slide'}];
export const COIN_PACKS=[
 {id:'pocket',name:'작은 코인 주머니',coins:300,amount:1100},
 {id:'basket',name:'넉넉한 코인 바구니',coins:1000,amount:3300},
 {id:'chest',name:'커다란 코인 상자',coins:2200,amount:6600},
] as const;
export type CoinPackId=typeof COIN_PACKS[number]['id'];
export function rewardCoins(level:number){return 30+level*5;}
