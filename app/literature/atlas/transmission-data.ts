import type {Entity, Relation, Source} from "./network.ts";

export const transmissionSources: Source[] = [
  {id:"mo-yan-autobiography",title:"Mo Yan – The Story of My Life",editor:"莫言",publisher:"Nobel Prize Outreach",year:"2012",language:"en",locator:"童年讲故事及 1984 年入学后阅读译本的段落",note:"莫言自述阅读卡夫卡、福克纳与马尔克斯的经历",url:"https://www.nobelprize.org/prizes/literature/2012/yan/biographical/"},
  {id:"kawabata-heian",title:"Japan, the Beautiful and Myself",editor:"川端康成",publisher:"Nobel Prize Outreach",year:"1968",language:"en",locator:"平安文学段落及紧接其后的童年阅读回忆",note:"川端论平安文学及个人阅读经历",url:"https://www.nobelprize.org/prizes/literature/1968/kawabata/lecture/"},

  {id:"dogen-saet",title:"Dōgen (1200–1253)",editor:"Rein Raud",publisher:"St Andrews Encyclopaedia of Theology",year:"2024",language:"en",locator:"生平章节，访宋及返日段落",note:"天童如净与道元的师承",url:"https://www.saet.ac.uk/Buddhism/Dogen"},
  {id:"genji-exhibition", title:"The Tale of Genji: A Japanese Classic Illuminated", editor:"The Metropolitan Museum of Art", publisher:"The Metropolitan Museum of Art", year:"2019", language:"en", locator:"Exhibition overview", note:"展览总览", url:"https://www.metmuseum.org/exhibitions/listings/2019/tale-of-genji"},
  {id:"genji-met", title:"The Tale of Genji: A Japanese Classic Illuminated", editor:"John T. Carpenter、Melissa McCormick 等", publisher:"The Metropolitan Museum of Art", year:"2019", language:"en", locator:"Chapter One，图 7、8 附近", note:"平安宫廷的白居易接受", url:"https://resources.metmuseum.org/resources/metpublications/pdf/The_Tale_of_Genji_A_Japanese_Classic_Illuminated.pdf#page=90"},
  {id:"kawabata-lecture", title:"Japan, the Beautiful and Myself", editor:"川端康成", publisher:"Nobel Prize Outreach", year:"1968", language:"en", locator:"讲演英译版开头及论禅段落", note:"川端康成诺贝尔讲演", url:"https://www.nobelprize.org/prizes/literature/1968/kawabata/lecture/"},
  {id:"oe-lecture", title:"Japan, the Ambiguous, and Myself", editor:"大江健三郎", publisher:"Nobel Prize Outreach", year:"1994", language:"en", locator:"讲演英译版讨论川端康成与叶芝的段落", note:"大江健三郎诺贝尔讲演", url:"https://www.nobelprize.org/prizes/literature/1994/oe/lecture/"},
  {id:"tagore-reception", title:"Tagore and His India", editor:"阿马蒂亚·森", publisher:"The New York Review of Books", year:"1997", language:"en", locator:"讨论英语《吉檀迦利》1913 年重印的段落", note:"英语出版和接受史", url:"https://www.nybooks.com/articles/1997/06/26/tagore-and-his-india/"},
];

export const transmissionEntities: Entity[] = [
  {id:"author:mo-yan",name:"莫言",alias:"Mo Yan",kind:"作家",country:"中国"},
  {id:"author:faulkner",name:"威廉·福克纳",alias:"William Faulkner",kind:"作家",country:"美国"},
  {id:"author:garcia-marquez",name:"加夫列尔·加西亚·马尔克斯",alias:"Gabriel García Márquez García Marquez",kind:"作家",country:"哥伦比亚"},
  {id:"work:pillow-book",name:"枕草子",alias:"枕草子 The Pillow Book",kind:"作品",country:"日本"},
  {id:"author:sei-shonagon",name:"清少纳言",alias:"清少納言 Sei Shōnagon Sei Shonagon",kind:"作家",country:"日本"},
  {id:"work:tales-of-ise",name:"伊势物语",alias:"伊勢物語 The Tales of Ise",kind:"作品",country:"日本"},
  {id:"work:kokinshu",name:"古今和歌集",alias:"古今和歌集 Kokinshu Kokin Wakashū",kind:"作品",country:"日本"},

  {id:"author:bai-juyi", name:"白居易", alias:"Bai Juyi 白楽天", kind:"作家", country:"中国"},
  {id:"work:everlasting-sorrow", name:"长恨歌", alias:"長恨歌 Song of Everlasting Sorrow", kind:"作品", country:"中国"},
  {id:"author:murasaki", name:"紫式部", alias:"Murasaki Shikibu", kind:"作家", country:"日本"},
  {id:"work:genji", name:"源氏物语", alias:"源氏物語 The Tale of Genji", kind:"作品", country:"日本", workId:"genji"},
  {id:"character:hikaru-genji", name:"光源氏", alias:"光源氏 Hikaru Genji Shining Prince", kind:"人物", country:"日本"},
  {id:"thought:zen", name:"禅", alias:"禅宗 Zen Chan", kind:"思想", country:""},
  {id:"school:caodong", name:"曹洞宗（中国）", alias:"Caodong Chan 曹洞禪", kind:"流派", country:"中国"},
  {id:"person:rujing", name:"天童如净", alias:"天童如浄 Tiantong Rujing Nyojō", kind:"人物", country:"中国"},
  {id:"author:dogen", name:"道元", alias:"道元禅師 Dōgen Dogen", kind:"作家", country:"日本"},
  {id:"work:dogen-seasons", name:"道元的四季和歌", alias:"Innate Spirit", kind:"作品", country:"日本"},
  {id:"work:kawabata-lecture", name:"美丽的日本与我", alias:"美しい日本の私 Japan, the Beautiful and Myself", kind:"作品", country:"日本"},
  {id:"author:oe", name:"大江健三郎", alias:"大江健三郎 Ōe Kenzaburō Oe Kenzaburo", kind:"作家", country:"日本"},
  {id:"work:oe-lecture", name:"暧昧的日本与我", alias:"あいまいな日本の私 Japan, the Ambiguous, and Myself", kind:"作品", country:"日本"},
  {id:"event:gitanjali-reception", name:"《吉檀迦利》的英语版接受", alias:"English reception of Gitanjali", kind:"事件", country:"英国"},
];

export const transmissionRelations: Relation[] = [
  {from:"work:genji",to:"author:kawabata",type:"自述亲近",source:"kawabata-heian",evidence:"川端回忆平安古典是他少年时期的主要读物，并称《源氏物语》对他意义最深。",status:"作者自述证实"},
  {from:"work:genji",to:"work:kawabata-lecture",type:"引入",source:"kawabata-heian",evidence:"川端在讲演中专门评价《源氏物语》，并讨论后世对作品的改写与接受。",year:1968,status:"原始讲演证实"},
  {from:"work:pillow-book",to:"work:kawabata-lecture",type:"引入",source:"kawabata-heian",evidence:"川端在同一段落并举《枕草子》和《源氏物语》，讨论日本古典散文。",year:1968,status:"原始讲演证实"},
  {from:"author:sei-shonagon",to:"work:pillow-book",type:"创作",source:"kawabata-heian",evidence:"川端讲演将《枕草子》署名为清少纳言。",status:"原始讲演证实"},
  {from:"work:tales-of-ise",to:"work:kawabata-lecture",type:"引入",source:"kawabata-heian",evidence:"川端在回顾平安文学时，把《伊势物语》列为经典叙事的早期代表。",year:1968,status:"原始讲演证实"},
  {from:"work:kokinshu",to:"work:kawabata-lecture",type:"引入",source:"kawabata-heian",evidence:"川端在同一段落介绍了十世纪初的首部敕撰和歌集《古今和歌集》。",year:1968,status:"原始讲演证实"},
  {from:"author:faulkner",to:"author:mo-yan",type:"文学影响",source:"mo-yan-autobiography",evidence:"莫言自述阅读福克纳等人的译作后，受到启发而把创作重心放到故乡。",status:"作者自述支持"},
  {from:"author:garcia-marquez",to:"author:mo-yan",type:"文学影响",source:"mo-yan-autobiography",evidence:"莫言自述马尔克斯等人的译作启发他以故乡建构自己的小说世界。",status:"作者自述支持"},
  {from:"author:kafka",to:"author:mo-yan",type:"接受",source:"mo-yan-autobiography",evidence:"莫言在自传中回忆阅读卡夫卡和马尔克斯。此条记录阅读经历。",status:"作者自述证实"},

  {from:"author:bai-juyi",to:"work:everlasting-sorrow",type:"创作",source:"genji-met",evidence:"目录论文将《长恨歌》署名为白居易。",status:"书目证实"},
  {from:"work:everlasting-sorrow",to:"work:genji",type:"文学影响",source:"genji-met",evidence:"展览图录第一章将《长恨歌》列为《源氏物语》的关键中国文学来源。",status:"学术图录支持"},
  {from:"author:murasaki",to:"work:genji",type:"创作",source:"genji-exhibition",evidence:"展览总览将作品署名为紫式部，并将其置于十一世纪初的日本宫廷。",status:"馆方资料证实"},
  {from:"character:hikaru-genji",to:"work:genji",type:"所属作品",source:"genji-exhibition",evidence:"展览总览将光源氏列为故事的主要虚构人物。",status:"馆方资料证实"},
  {from:"thought:zen",to:"school:caodong",type:"思想关联",source:"dogen-saet",evidence:"文章将曹洞作为中国禅的传承之一，讨论其与道元修行的联系。",status:"学术资料支持"},
  {from:"school:caodong",to:"person:rujing",type:"传承",source:"dogen-saet",evidence:"文章将天童如净归入曹洞禅传统。",status:"学术资料支持"},
  {from:"person:rujing",to:"author:dogen",type:"师承",source:"dogen-saet",evidence:"道元访宋期间从如净学习，1227 年获认可后返回日本。",year:1227,status:"学术资料支持"},
  {from:"thought:zen",to:"author:dogen",type:"思想关联",source:"kawabata-lecture",evidence:"川端在讲演中把道元咏物的四季和歌置于他的禅修背景中。",status:"作者解读"},
  {from:"author:dogen",to:"work:dogen-seasons",type:"创作",source:"kawabata-lecture",evidence:"讲演开篇第一首和歌署名道元。",status:"原始讲演证实"},
  {from:"work:dogen-seasons",to:"work:kawabata-lecture",type:"引入",source:"kawabata-lecture",evidence:"川端以道元四季和歌开篇，并在后文重提该诗。",year:1968,status:"原始讲演证实"},
  {from:"author:kawabata",to:"work:kawabata-lecture",type:"创作",source:"kawabata-lecture",evidence:"档案载明讲演者为川端康成，讲演日期为 1968 年 12 月 12 日。",year:1968,status:"原始讲演证实"},
  {from:"work:kawabata-lecture",to:"work:oe-lecture",type:"回应",source:"oe-lecture",evidence:"大江提到川端的讲演标题，并将自己所用的「暧昧」与川端所用的「美丽」对照。",year:1994,status:"原始讲演证实"},
  {from:"author:oe",to:"work:oe-lecture",type:"创作",source:"oe-lecture",evidence:"档案载明讲演者为大江健三郎，讲演日期为 1994 年 12 月 7 日。",year:1994,status:"原始讲演证实"},
  {from:"author:yeats",to:"work:oe-lecture",type:"自述亲近",source:"oe-lecture",evidence:"大江在讲演中谈到自己对叶芝的精神亲近感。",year:1994,status:"原始讲演证实"},
  {from:"work:song-offerings",to:"event:gitanjali-reception",type:"接受",source:"tagore-reception",evidence:"森记录伦敦 1913 年英语商业版在同年获奖消息公布前已多次重印。",year:1913,status:"学者据出版史叙述"},
];

type Route = {id:string;title:string;description:string;steps:{from:string;to:string;method:string;where:string;language:string;when:string}[]};
export const transmissionRoutes: Route[] = [
  {id:"tang-heian",title:"从唐诗到平安物语",description:"由白居易的叙事诗出发，循图录所指出的文本来源，进入《源氏物语》的宫廷叙事。",steps:[
    {from:"author:bai-juyi",to:"work:everlasting-sorrow",method:"诗歌创作",where:"唐代中国",language:"汉文",when:"唐代"},
    {from:"work:everlasting-sorrow",to:"work:genji",method:"文学接受",where:"中国至日本平安宫廷",language:"汉文至日文",when:"十一世纪初"},
  ]},
  {id:"zen-literature",title:"禅、和歌与现代日本文学论述",description:"从中国曹洞禅与道元的访宋师承出发，考察禅与和歌在川端讲演中的重新阐释，以及大江后来对题名的回应。",steps:[
    {from:"thought:zen",to:"school:caodong",method:"思想支系",where:"中国",language:"汉文传统",when:"形成时间见相关史料"},
    {from:"school:caodong",to:"person:rujing",method:"宗派传承",where:"南宋",language:"汉文传统",when:"十三世纪"},
    {from:"person:rujing",to:"author:dogen",method:"访学与师承",where:"中国至日本",language:"汉文文献及英文学术资料",when:"1227 年返日"},
    {from:"author:dogen",to:"work:dogen-seasons",method:"和歌创作",where:"日本",language:"日文",when:"具体写作时间未核定"},
    {from:"work:dogen-seasons",to:"work:kawabata-lecture",method:"讲演引述",where:"斯德哥尔摩",language:"日文讲演及英文档案",when:"1968"},
    {from:"work:kawabata-lecture",to:"work:oe-lecture",method:"题名回应",where:"斯德哥尔摩",language:"英文档案",when:"1994"},
  ]},
  {id:"bengali-english",title:"《吉檀迦利》的英语传播",description:"从泰戈尔自译到英国重印，同时查阅英语版的序言与早期出版机构。",steps:[
    {from:"author:tagore",to:"work:song-offerings",method:"作者自译",where:"印度至英国",language:"孟加拉语至英语",when:"1912 版"},
    {from:"work:song-offerings",to:"event:gitanjali-reception",method:"商业出版与重印",where:"伦敦",language:"英语",when:"1913"},
  ]},
  {id:"heian-kawabata-oe",title:"从平安物语到川端与大江",description:"沿两篇诺奖讲演，查阅《源氏物语》在川端讲演中的出现，以及大江对川端题名的回应。",steps:[
    {from:"work:genji",to:"work:kawabata-lecture",method:"经典评述",where:"斯德哥尔摩",language:"日文讲演及英文档案",when:"1968"},
    {from:"work:kawabata-lecture",to:"work:oe-lecture",method:"题名回应",where:"斯德哥尔摩",language:"日文讲演及英文档案",when:"1994"},
  ]},
  {id:"tang-haiku-imagism",title:"从唐诗、俳句到英语意象主义",description:"从芭蕉对李白的致意出发，沿日本短诗在英语现代诗中的形式借鉴继续阅读。",steps:[
    {from:"author:li-bai",to:"author:catalog:research_2",method:"阅读与致意",where:"中国至日本",language:"汉文至日文",when:"十七世纪"},
    {from:"author:catalog:research_2",to:"thought:haiku",method:"发句写作",where:"日本",language:"日文",when:"十七世纪"},
    {from:"thought:haiku",to:"school:imagism",method:"形式借鉴",where:"日本至英美",language:"日文与英语",when:"二十世纪初"},
    {from:"school:imagism",to:"school:modernism",method:"流派支系",where:"英美",language:"英语",when:"二十世纪初"},
  ]},
  {id:"romanticism-to-surrealism",title:"从浪漫主义到象征主义、超现实主义",description:"沿诗歌史的传承关系查阅三个流派，并可从关系网络继续探索达达主义与意象主义。",steps:[
    {from:"school:romanticism",to:"school:symbolism",method:"审美传统延续",where:"欧洲，尤其法国",language:"法语等",when:"十九世纪"},
    {from:"school:symbolism",to:"school:surrealism",method:"诗歌先驱与后继",where:"法国",language:"法语",when:"十九世纪末至二十世纪初"},
  ]},
];

export const comparisonNotes: Record<string,{background:string;form:string;themes:string[];source:string}> = {
  "author:kawabata":{background:"战后日本小说家，1968 年诺贝尔文学奖得主。",form:"获奖讲演借古典和歌和宗教经验讨论文学。",themes:["文学中的自我定位","日本文化表述"],source:"kawabata-lecture"},
  "author:oe":{background:"战后日本小说家，1994 年诺贝尔文学奖得主。",form:"获奖讲演从战后历史出发，反思文学的公共责任。",themes:["文学中的自我定位","日本文化表述"],source:"oe-lecture"},
  "thought:zen":{background:"由禅宗实践、文献与多种传承组成的思想传统。",form:"从学术条目阅读访学、传承及修行，再与文学家在讲演中的选材对照。",themes:["禅与文学"],source:"dogen-saet"},
  "work:everlasting-sorrow":{background:"唐代宫廷故事进入叙事诗。",form:"长篇叙事诗以宫廷爱情和死亡组织情节。",themes:["宫廷","记忆与失落"],source:"genji-met"},
  "work:genji":{background:"平安日本的宫廷文化。",form:"长篇物语以人物关系展开宫廷生活。",themes:["宫廷","记忆与失落"],source:"genji-exhibition"},
  "work:kawabata-lecture":{background:"川端在获奖讲演中介绍日本古典文学与美学。",form:"由和歌与茶道等例子进入禅与文学。",themes:["文学中的自我定位","日本文化表述"],source:"kawabata-lecture"},
  "work:oe-lecture":{background:"大江在获奖讲演中讨论战后经验与文学责任。",form:"改写前代讲演题名，并谈到欧洲文学阅读经验。",themes:["文学中的自我定位","日本文化表述"],source:"oe-lecture"},
  "work:song-offerings":{background:"从孟加拉语诗作到伦敦英语出版。",form:"作者自译的英语诗选附叶芝序。",themes:["跨语种出版"],source:"song-offerings"},
};
