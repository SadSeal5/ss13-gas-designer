# SS13 gas setup designer

[English](README.md)

**Buradan kullan: https://sadseal5.github.io/ss13-gas-designer/**

Ne kadar Nitrium, Pluoxium (oksijenin yerine geçen gaz), Hyper-Noblium ya da başka bir gaz istediğini yaz. Sayfa sana üç basit atmos
kurulumunu oyunun kendi görselleriyle karo karo çizer; bütün ayarları, gereken eşyaları, inşa sırasını ve her aşamada ne yapacağını
söyler.

![Uzman kurulumu açıkken sayfa](docs/page.tr.png)

[/tg/station](https://github.com/tgstation/tgstation) tabanlı Space Station 13 sunucuları içindir. Sayılar
[PsychonautStation](https://github.com/psychonaut-station/PsychonautStation) kodundan gelir, başka fork'larda farklı olabilir.

- [Hızlı başlangıç](#hızlı-başlangıç)
- [Üç kurulum](#üç-kurulum)
- [Gazlar](#gazlar)
- [Karışımı solumak](#karışımı-solumak)
- [Güvenlik](#güvenlik)
- [Borudaki eski gaz](#borudaki-eski-gaz)
- [Bir şey ters giderse](#bir-şey-ters-giderse)
- [Kaynak planlayıcı](#kaynak-planlayıcı)
- [Çevrimdışı kullanım ve plan paylaşma](#çevrimdışı-kullanım-ve-plan-paylaşma)
- [Nasıl çalışıyor](#nasıl-çalışıyor)
- [Neler yok](#neler-yok)
- [Lisans](#lisans)

## Hızlı başlangıç

1. Sayfayı aç. 225 mol Nitrium, 225 mol Pluoxium ve 50 mol Hyper-Noblium ile başlar. Miktarları değiştir, × ile gaz çıkar, yeni gaz
   ekle ya da hazır karışımlardan birine bas.
2. Thermomachine'lerindeki parçayı seç: T1 ile T4 arası. Bir gaz daha iyisini isterse sayfa söyler.
3. Bir kurulum seç: Ghetto gas, Uzman ya da Professional Atmosian. Süresi sekmenin üstünde yazar.
4. Aşamaları soldan sağa yap. Harita kuracağın her şeyi gösterir ve değişmez, sadece o aşamanın istasyonu
   parlar. Her aşamanın ayarları ve işaretleyebileceğin adımları var.
5. Haritada bir parçaya tıklayınca ne olduğu ve nasıl ayarlanacağı çıkar. "Planı 90° döndür" haritayı odana uydurur.
6. Malzeme listesi ve inşa sırası sayfanın altındadır. "Tarifi kopyala" bütün adımları yazı olarak kopyalar, örneğin oyundaki bir kâğıda
   yapıştırmak için.

## Üç kurulum

Süreler sayfanın açıldığı karışım ve T1 parçalar içindir; yalnızca Hyper-Noblium'un istediği thermomachine T3'tür. İnşa süresi hariçtir.

| | Ghetto gas | Uzman | Professional Atmosian |
| --- | --- | --- | --- |
| Reaksiyon nerede | tek karoda bir canister | 3 karoluk tek oda | iki 3×3 oda ve üç mor hat |
| Süre | yaklaşık 75 dakika | yaklaşık 49 dakika | yaklaşık 17 dakika |
| Yer | 8×5 karo | 9×6 karo | 9×7, 5×10, iki tane 7×4 ve 8×4 karo |
| Thermomachine | 1 | 1 | 7 |
| Holofan projektörü | yok | 2 | 4 |
| Portable Pipe Scrubber | 3 | 1, temizlik için | yok |
| Çalışma şekli | gazlar sırayla | gazlar sırayla | bütün gazlar aynı anda |

Karışım yapan her kurulum bir de küçük bir karıştırma hattı ister: üç gaz için 4×2 karo.

### Ghetto gas

![Ghetto gas](docs/ghetto.tr.png)

Reaksiyon, connector'a takılı bir canister'ın içinde olur. Oda yok, yere döşenen scrubber yok: gazı borudan Portable Pipe Scrubber
makineleri çeker. Normal Portable Air Scrubber burada olmaz; borudan değil havadan çeker ve ateşte yaklaşık 16 saniyede bozulur.

- Tritium için reaktör canister'ı sökülür, gaz borunun içinde yanar.
- Dolan scrubber'ı boşaltma connector'ına taşı ve yönünü dışarı çevir.

### Uzman

![Uzman](docs/expert.tr.png)

ATMOS holofan'larla çevrili tek oda bütün gazları yapar.

- **Vana kapalı:** injector tritium ateşini besler, iki scrubber da sadece tritium çeker.
- **Vana açık:** borular ve oda bir halka olur. Scrubber'lar gazı çeker, thermomachine soğutur ya da ısıtır, injector odaya geri basar. BZ ve
  Nitrium böyle yapılır.
- Pluoxium ve Hyper-Noblium bitene kadar borularda kalır, böylesi daha hızlıdır.
- Sonunda scrubber'lar yalnızca ürünü süzer, bu yüzden filter gerekmez.

### Professional Atmosian

![Professional Atmosian](docs/pro.tr.png)

Bütün istasyonlar bir kez kurulur, aşamalar arasında hiçbir şey sökülmez. Her gazın kendi boruları vardır.

- **Tritium:** 3×3 oda; beş scrubber tritium'u, ikisi egzozu çeker.
- **BZ:** 3×3 oda, çünkü BZ ne kadar geniş yerdeyse o kadar hızlı oluşur.
- **Diğer her gaz:** mor bir hat; canister'lar, bir thermomachine, reaksiyonun olduğu canister ve bir filter.

## Gazlar

Oyunun istediği şartlar ve kurulumların bunu nasıl sağladığı. Sıcaklıklar kelvin cinsindendir.

| Gaz | Neyden yapılır | Ne zaman oluşur | Nasıl |
| --- | --- | --- | --- |
| BZ | Nitrous Oxide, Plasma | 313 K altı | Soğuk, düşük basınçlı ve geniş bir yerde |
| Tritium | Plasma, Oxygen | ateşte | Plazmadan çok daha fazla oksijen: en az 96 katı |
| Pluoxium | Carbon Dioxide, Oxygen, çok az Tritium | 50 ile 273 K arası | 80 K'de saniyeler içinde |
| Nitrium | Tritium, Nitrogen, BZ | 1500 K üstü | Biraz oksijen, tritium'un bir kısmını yakıp ısıyı sağlar; sonra 400 K'e soğut |
| Hyper-Noblium | Nitrogen, Tritium, yanında BZ | 15 K altı | T3 thermomachine 13 K'de, BZ ısınmasını önler |
| Freon | Plasma, Carbon Dioxide, BZ | 473 K üstü | 573 K |
| Healium | Freon, BZ | 25 ile 300 K arası | 80 K |

Senin getirmen gerekenler yalnızca Oxygen, Nitrogen, Carbon Dioxide, Plasma ve Nitrous Oxide. BZ ve Tritium gibi ara gazların kendi aşaması
vardır ve hesaba katılmıştır.

## Karışımı solumak

Pluoxium nefeste oksijenin 8 katı sayılır. Bu yüzden azı yeter, tankın geri kalanı Nitrium olabilir. Sayfa karışımına göre çıkış basıncını
hesaplar. Açılıştaki karışım için:

- Tankı **16 kPa** yap. Nitrium 7,2 kPa olur.
- Nitrium 5 kPa'nın üstünde hız verir, 10 kPa'nın üstünde zehirler, 15 kPa'nın üstünde akciğerlere zarar verir.

## Güvenlik

- **Holofan gazı tutar, ısıyı tutmaz.** Bir şey yakmadan önce holofan'ların durduğu karoların havasını Portable Air Pump ile çek. Isı vakumdan
  geçmez. Bunu atlarsan ateş bütün atmos'u ısıtır.
- **Bir projektör 6 holofan tutar.** Elindeyken sol tıklarsan hepsi silinir. Sağ tıklarsan 40 saniye neredeyse şeffaf olurlar.
- **Holofan'dan insanlar geçebilir**, EMP de onu bozabilir. Bir şey yanarken kimseyi yaklaştırma.
- **Yanan tritium radyasyon yayar.** 6 karo uzakta dur ya da radiation suit giy.
- Hardsuit giy ve internals kullan. Bir şeyi açmadan önce her hattı analyzer ile kaçağa karşı kontrol et.
- Odanın iki köşesinde birer duvar bırak ya da odayı bir duvarın yanına kur. Air alarm ve igniter düğmesi duvara asılır.

## Borudaki eski gaz

Söktüğün canister arkasında gaz bırakır: yanındaki mixer ya da pompanın girişinde 336 mol'e kadar. Bu gaz sıradaki canister'a karışır. Ghetto
reaktöründe 100 mol eski oksijen, Nitrium'un 7.000 K yerine 36.000 K'e çıkmasına yeter; canister 10.000 K'de erir.

- **Ghetto gas ve Uzman** bütün gazlar için aynı boruları kullanır. Her aşama temizlikle başlar: gazı değişen her connector'a, bütün gazları
  seçili bir Portable Pipe Scrubber'ı birkaç saniye tak. Adımlar hangileri olduğunu yazar, süresi hesaba katılmıştır.
- **Professional Atmosian** temizlik istemez. Bir istasyonun boruları başka gaz görmez.
- Tritium ateşinden sonra önce mixer'ı kapat, injector mor boruyu boşaltsın. Yoksa içinde plazma ve oksijen kalır.
- 5 mol Hyper-Noblium bile 20 K'in üstünde bütün reaksiyonları durdurur. Kurulumu yeniden kullanmadan önce iyi temizle.
- Yapılacak miktarlara geride kalan gaz eklenmiştir.

## Bir şey ters giderse

| Gördüğün | Yapacağın |
| --- | --- |
| Yan yana iki boru birleşti | Her hattı haritadaki rengine boya, farklı renkler birleşmez |
| Tritium çıkmıyor | Oksijen az. Plazmanın 96 katından fazla oksijen kalsın |
| Ateş yanmıyor | Igniter ile düğmenin ID'si aynı mı, mixer hâlâ %100 oksijende mi, bak |
| Hyper-Noblium oluşmuyor | Gaz 15 K'in altında olmalı. T1 ve T2 thermomachine bunu yapamaz, T3 13 K'e iner |
| Nitrium azalıyor | 343 K'in altında, oksijen varken bozulur. 400 K'de dur ve çek |
| Reaksiyon başlamıyor ya da fazla ısınıyor | Boruda eski gaz var, yukarıya bak |
| BZ yavaşladı | 313 K'i geçmiş ya da basınç yüksek. Soğut, tek seferde daha az gaz kullan |
| Air alarm başka yeri gösteriyor | Multitool ile önce air sensor'a, sonra kilidi açık alarm'a tıkla |
| Pipe Scrubber durdu | 2533 kPa'da dolmuştur. Boşaltma connector'ında boşalt |

## Kaynak planlayıcı

[İkinci sayfa](https://sadseal5.github.io/ss13-gas-designer/gas_designer.html) diğer gazları, karışımları, crystallizer ürünlerini ve HFR'yi
hesaplar. Elindeki gazdan bunları yapmanın en verimli yolunu bulur ve MetaStation ya da DeltaStation'da nerede yapılacağını gösterir. Kurulum
çizmez.

## Çevrimdışı kullanım ve plan paylaşma

`gas_setup_designer.html` dosyasını indirip tarayıcıda aç. Tek dosyadır, internetsiz çalışır. `gas_designer.html` de öyle; haritalar için
yanında `img` klasörü dursun.

Bütün seçimler adrestedir, paylaşmak için adresi kopyala:

```
https://sadseal5.github.io/ss13-gas-designer/#gas=nitrium:300,pluoxium:300&setup=expert&tier=3&lang=tr
```

| Ad | Değerler |
| --- | --- |
| `gas` | `nitrium`, `pluoxium`, `hypernoblium`, `tritium`, `bz`, `freon`, `healium`; her birinin yanında `:` ve mol, en fazla 5000 |
| `setup` | `ghetto`, `expert`, `pro` |
| `tier` | `1` ile `4` arası |
| `lang` | `tr`, `en`. Yazmazsan tarayıcının dilini kullanır |

## Nasıl çalışıyor

Sayfadaki hiçbir tarif sabit değildir. Her miktar için kurulumu yarım saniyelik adımlarla oynatır; reaksiyonlar, borular,
thermomachine'ler, scrubber'lar, pompalar, oda zemini ve igniter oyunun kodundan yeniden yazılmıştır. Makinelere yazabileceğin basınç ve
yüzdeleri doldurur, yeterince gaz çıkana kadar daha çok gazla ya da daha çok turla yeniden dener.

Kodun düzeni, testler ve oyun kodu değişince ne yapılacağı İngilizce README'de: [Working on the code](README.md#working-on-the-code).

## Neler yok

- Kurulumlar simülasyonla denendi, sunucuda denenmedi. Holofan karoları vakum sayılır. Doldurma ve scrubber taşıma 30'ar, connector
  temizleme 20 saniye alınır, inşa süresi sayılmaz.
- Listede olmayan gazlar, kristaller ve HFR için kurulum yok.

Kaynak planlayıcının sınırları İngilizce README'de: [Not covered](README.md#not-covered).

## Lisans

Kod, oyunun atmos kodundan türetilmiştir ve GNU AGPL v3 ile lisanslıdır, bkz. `LICENSE`.

`img`, `docs`, `src/art.js` ve `src/kit.js` içindeki görseller [/tg/station](https://github.com/tgstation/tgstation) ve
[PsychonautStation](https://github.com/psychonaut-station/PsychonautStation) ikonlarından ve haritalarından yapılmıştır,
[CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
