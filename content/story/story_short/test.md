
# Obsidian




## 翔豸語
需對應css
```


```



## 圖片

#### 單獨圖片

但要用東西包起來！而且沒標題的話就沒標題。

400
```
>[!figbox|400]
>![|400](位置)
><span style="font-size:0.875em">圖說</span>
```
260
```
>[!figbox|200]
>![|260](21052611.jpg)
><span style="font-size:0.875em">圖說</span>
```


>[!figbox|200] 啊
>![|260](21052611.jpg)
><span style="font-size:0.875em">圖說</span>

#### Gallery

```
> [!gallery]
> ![|200](圖1網址)
> <span style="font-size:0.875em">圖說</span>
>
> ![|200](圖2網址)
> <span style="font-size:0.875em">圖說</span>
```

> [!gallery]
>![|260](21052611.jpg)
> <span style="font-size:0.875em">圖說</span>
>
>![|260](21052611.jpg)
> <span style="font-size:0.875em">圖說</span>

## 模塊雛形

之後會需要處理顏色，現在先不管
我想標頭會需要特地處理字型跟背景色塊，但如果沒填寫標頭，就直接給他留空。感覺基本上標頭就是粗體啦，直接指定粗體就行。至於內文框應該就跟其標題分開就好，這樣也比較好看出有內文。

### 主要資訊框
#### 角色與神祇
`character`、`deity`

```
> [!ocbox] 名字<br>原語言的本名
> 主要別稱
> ![|400](http://false)
> <span style="font-size:0.875em">圖說</span>
> ###### 重要職位
> - **任期**: 
> - **君主**: 
> - **前任**: 
> - **繼任**: 
> ###### 基本資料
> - **出生**: 
> - **逝世**: 
> - **父**: 
> - **母**: 
> - **配偶**: 
> - **子嗣**: 
> - **親屬**: 
```

> [!ocbox] 名字<br>原語言的本名
> 主要別稱
> ![|400](http://false)
> <span style="font-size:0.875em">圖說</span>
> ###### 重要職位
> - **任期**: 
> - **君主**: 
> - **前任**: 
> - **繼任**: 
> ###### 基本資料
> - **出生**: 
> - **逝世**: 
> - **父**: 
> - **母**: 
> - **配偶**: 
> - **子嗣**: 
> - **親屬**: 

#### 地理與政權
`geography`、`polity`
可能會有地圖

```
```

#### 生物
`organism` `deity`
生物/動物
生物/植物
最特別
之後再換算

```
> [!taxobox] 種名或屬名<br>_斜體學名_
> **化石時期：描述，數字–數字 Ma**
> {{fossil: 不-確定 / 確-定 / 單點 }}
> ![|400](https://no)
> <span style="font-size:0.875em">圖片說明文字</span>
> ###### 保護狀況
> {{LC}}
> ###### 科學分類
> - **界**: 動物界 *Animalia*
> - **門**: 
> - **綱**: 
> - **目**: 
> - **演化支**: 
> - **科**: 
> - **屬**: _屬_
> - **種**: **鬼丸秋水翼龍** **_Q. onimaru_**<br><span style="font-size:0.875em">Wang, 行皋4726</span>
> ###### 二名法
> _學名_<span style="font-size:0.875em">Wang, 行皋4726</span> 
```

#### 建築與地標
`building` `landmark`

```
```

#### 文化與語言
`culture`
```
```

#### 器物與作品
`artifacts`、`story`
器物與作品/作品
器物與作品/器物

作品類
```
> [!infobox] 作品名
> ![|400](https://no)
> <span style="font-size:0.875em">圖片說明文字</span>
> ###### 基本資訊
> - **原名**: 
> - **作者**: 誰
> - **年代**: 
> - **語言**: 
> - **類型**: 
> - **主題**: 
```

> [!infobox] 作品名
> ![|400](https://no)
> <span style="font-size:0.875em">圖片說明文字</span>
> ###### 基本資訊
> - **原名**: 
> - **作者**: 誰
> - **年代**: 
> - **語言**: 
> - **類型**: 
> - **主題**: 

#### 歷史與事件
`event`


```
```

#### 文庫
文庫/短篇
文庫/長篇
`story`
文庫作品，看情況改；編輯寫人數跟輯（少於4人不用寫人數）也可另加說明如奉敕等
```
> [!libbox] 作品名
> <font color=gray>作者：</font>作者本人　<font color=gray>所屬政權</font>
> <span style="font-size:0.875em">行皋？年</span>
```


> [!libbox]
> <font color=gray>作者：</font>作者本人　<font color=gray>所屬政權</font>
> <span style="font-size:0.875em">行皋？年</span>


雜劇
有專屬的語法
跟正文有一樣的字體尺寸及編排
沒標頭


```
> [!zaju] 第一折
> <i>〔正末扮嘯狼負劍上〕</i>在下複姓銀月，母名荊棘，本名嘯狼是也。只見那：<i>〔舞劍科，唱〕</i>
>
> 	<b>【仙呂宮·點絳唇】<u>長</u>嘯引驚波，<u>劍</u>氣沖牛斗，<u>恰不合</u>逢陽九。獨憶前遊，<u>則又是</u>涕淚沾衣袖。</b>
>
> <i>〔云〕</i>人道是：襟袖清風夜露沾，天涯歌嘯一身還。
>
> <b>【天下樂】<u>恁那廂</u>變化滄桑土又丘，</b><i>〔白〕</i>我只知皮卡丘，<i>〔唱〕</i><b>綢<u>也波</u>繆。</b>

> [!zaju]
> <i>〔云〕</i>這是沒有標題的劇本段落。
```

> [!zaju] 第一折
> <i>〔正末扮嘯狼負劍上〕</i>在下複姓銀月，母名荊棘，本名嘯狼是也。只見那：<i>〔舞劍科，唱〕</i>
>
> <b>【仙呂宮·點絳唇】<u>長</u>嘯引驚波，<u>劍</u>氣沖牛斗，<u>恰不合</u>逢陽九。獨憶前遊，<u>則又是</u>涕淚沾衣袖。</b>
>
> <i>〔云〕</i>人道是：襟袖清風夜露沾，天涯歌嘯一身還。
>
> <b>【天下樂】<u>恁那廂</u>變化滄桑土又丘，</b><i>〔白〕</i>我只知皮卡丘，<i>〔唱〕</i><b>綢<u>也波</u>繆。</b>

有用obsidian css

> [!zaju]
> <i>〔云〕</i>這是沒有標題的劇本段落。


### 次要資訊框

#### 一般補充資料框

補充資料（應該要放到右側）
```
> [!sub-box] 小框標題（選填，不寫則直接顯示內容）
> ![|260](https:no)
> <span style="font-size:0.875em">圖片說明文字。</span>
> ###### 分區小標（選填）
> - **欄位一**：內容
> - **欄位二**：[[內部連結]]
> - **欄位三**：多行內容<br><span style="font-size:0.875em">補充說明</span>
```

> [!sub-box] 小框標題（選填，不寫則直接顯示內容）
> ![|260](https:no)
> <span style="font-size:0.875em">圖片說明文字。</span>
> ###### 分區小標（選填）
> - **欄位一**：內容
> - **欄位二**：[[內部連結]]
> - **欄位三**：多行內容<br><span style="font-size:0.875em">補充說明</span>

參見（獨立成行）跟引文一樣都是單純的全塡滿淺藍底色資訊box，不用具備標頭。
```
>[!refer] 參見：[[棲峽公子]]
```

>[!refer] 參見：[[棲峽公子]]

引文
```
>[!refer] 
>引用內文
```

>[!refer] 
>引用內文

#### 警告模板框

受到破壞而半保護
```
>[!fail] **⚠由於受到[破壞](https://zh.wikipedia.org/wiki/Wikipedia:VAND "Wikipedia:VAND")，此條目已依據[方針](https://zh.wikipedia.org/wiki/Wikipedia:%E4%BF%9D%E8%AD%B7 "Wikipedia:保護")獲得[半保護](https://zh.wikipedia.org/wiki/Wikipedia:%E5%8D%8A%E4%BF%9D%E8%AD%B7 "Wikipedia:半保護")。**
>  請參閱[保護方針](https://zh.wikipedia.org/wiki/Wikipedia:%E4%BF%9D%E8%AD%B7 "Wikipedia:保護")及[保護日誌](https://zh.wikipedia.org/w/index.php?title=Special:Log&type=protect&page=%E9%98%BF%E6%BE%A4%E8%8E%89%E4%BA%9E%C2%B7%E7%8F%AD%E5%85%8B%E6%96%AF)以獲取更多資訊。如果您不能修改此條目，您可以[請求修改](https://zh.wikipedia.org/w/index.php?title=Talk%3A%E9%98%BF%E6%BE%A4%E8%8E%89%E4%BA%9E%C2%B7%E7%8F%AD%E5%85%8B%E6%96%AF&preload=Template%3ASubmit+an+edit+request%2Fpreload&action=edit&section=new&editintro=Template%3AEditprotected%2Feditintro&nosummary=1&preloadtitle=&preloadparams%5B%5D=+%E7%B7%A8%E8%BC%AF%E8%AB%8B%E6%B1%82+2026-12-11+)、[在討論頁提出修改提議](https://zh.wikipedia.org/wiki/Talk:%E9%98%BF%E6%BE%A4%E8%8E%89%E4%BA%9E%C2%B7%E7%8F%AD%E5%85%8B%E6%96%AF "Talk:阿澤莉亞·班克斯")、[申請解除保護](https://zh.wikipedia.org/wiki/Wikipedia:%E8%AF%B7%E6%B1%82%E4%BF%9D%E6%8A%A4%E9%A1%B5%E9%9D%A2 "Wikipedia:請求保護頁面")、[登入](https://zh.wikipedia.org/wiki/Special:UserLogin "Special:UserLogin")或[創建帳號](https://zh.wikipedia.org/w/index.php?title=Special:Userlogin&type=signup)。
```

條目不完整
```
>[!warning] 文章正在編輯
>[這篇文章正在編輯](https://zh.wikisource.org/zh-hant/Wikisource:%E6%AD%A3%E6%96%87%E5%93%81%E8%B4%A8)。所收錄內容還不完整。不保證文章的任何部分都是可靠的、經過校對的或格式化的。
```

小提示
先不用改，預設可用
```
>[!tip]
>
```

>[!tip]
>
#### 分類框

頁尾分類
先不用做
```
>[!tldr] 分類
｜[IUCN絕滅物種](https://zh.wikipedia.org/wiki/Category:IUCN絕滅物種)｜行皋48世紀描述的動物｜[[鳴蟬大陸]]｜[[皋落盆地]]｜
```



### 內文折疊框
跟當下頁面一樣顏色（或說透明？），只是有框，內部沒有再區分顏色，內部也跟內文完全一樣，可以有多標題，不過裡面通常不會再放其他box，要放應該會正常顯示吧？

預設折疊如下，預設開啟改+
```
>[!foldbox]- 標題
>翻譯：坤琴公主
>>=-=〈壯行歌〉=-=
>
>=--=南驅=--=
>
>溯江何其滔滔兮，蹈孟夏而懷憂。
>傷永夜之侵南兮，願翔北風乎神渚。
>
>=--=崔嵬=--=
>
>溯江何其泠泠兮，踐春澤之華芳。
>
>=--=日缺=--=
>
>溯江何其濺濺兮，嬉荒川之洪蕨。
```

>[!foldbox]-
>翻譯：坤琴公主
>>=-=〈壯行歌〉=-=
>

>[!foldbox]
>翻譯：坤琴公主
>>=-=〈壯行歌〉=-=
>
>#### 南驅
>### 杰
>## 米
>
>
>溯江何其滔滔兮，蹈孟夏而懷憂。
>> [!ocbox]- 塗虎龍丹熙<br>Túkhǔlóne Kwāyǎl
>>坤琴公主
>> ![|400](https://images.plurk.com/7huZDrxlEGvzrjcrUeapCI.jpg)
>> <span style="font-size:0.875em">坤琴公主畫像</span>
>> ###### 基本資料
>> - **物種**: 智人
>> - **出生**: 行皋2896年2月19日<br><span style="font-size:0.875em">玄武王國昆吳城</span>
>> - **逝世**: 行皋2914年（17歲）<br><span style="font-size:0.875em">雁殷王國雁城</span>
> - **別名**: Sǎyōshīn<span style="font-size:0.875em">（以翔豸發音誤唸的稱號）</span><br>Mokamoka<br>Bohawn
> - **父**: [[玄武申止天王]]塗虎龍變蛟
> - **母**: 鬼馬夫人[[荼瓦倫·奧脫]]
> - **親屬**: 兄　劍鳶王子<br>兄　坤西王子<br>姊（同母）　劍南公主<br>姊（同母）　[[劍安公主]]<br>弟（出繼）　[[劍閣王子]]<br>妹（出繼）　麒麟公主

>[!foldbox]
>![|260](21052611.jpg)
><span style="font-size:0.875em">圖說</span>

