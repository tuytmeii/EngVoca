# Grounding A/B (qwen2.5:3b)

Old = prompt truoc grounding (commit 387c9a8); New = prompt hien tai (meaning/pos + few-shot).

| Tinh nang | Version | Dat tu dong | TB (s) |
|---|---|---|---|
| examples | old | 7/8 | 4.32 |
| examples | new | 7/8 | 3.81 |
| synonyms | old | 5/8 | 6.27 |
| synonyms | new | 8/8 | 4.30 |
| usage | old | 8/8 | 7.91 |
| usage | new | 5/8 | 3.59 |

## Output chi tiet (cham tay: dung nghia? dung ngu phap?)

### examples / bank (ngân hàng) / old - ok=True - 4.16s

```
1. [I plan to **bank** my savings in a local bank.]
   → [Tôi dự định sẽ gửi tiết kiệm vào một ngân hàng địa phương.]

2. [She **banked** her salary directly into her savings account.]
   → [Cô gửi lương vào tài khoản tiết kiệm của mình.]

3. [The **bank** refused to lend him money because of his poor credit history.]
   → [Ngân hàng từ chối cho vay tiền anh ấy vì lịch sử tín dụng của anh ấy không tốt.]
```

### examples / bank (ngân hàng) / new - ok=True - 3.67s

```
1. She **banked** her savings in a local bank.
   → Cô ấy đã gửi tiết kiệm vào một ngân hàng địa phương.
   
2. He **banked** his profits into a high-yield account.
   → Anh ấy đã gửi lợi nhuận vào một tài khoản sinh lời cao.

3. The **bank** was closed for the weekend.
   → Ngân hàng đóng cửa vào cuối tuần.
```

### examples / book (đặt chỗ, đặt trước) / old - ok=True - 4.22s

```
1. I **booked** a table for two at the restaurant last week.
   → **Tôi đặt chỗ** cho hai người tại nhà hàng tuần trước.

2. **I booked** my flight for next month today.
   → **Tôi đặt vé máy bay** cho tháng tới hôm nay.

3. She **booked** a ticket for the concert last night.
   → **She booked a ticket for the concert last night.** (Nếu bạn muốn dịch toàn bộ câu, sẽ là: **Nàng đặt vé cho buổi hòa nhạc hôm qua.**)
```

### examples / book (đặt chỗ, đặt trước) / new - ok=True - 3.79s

```
1. She **booked** a flight to Paris for next month.
   → Cô ấy đã đặt vé máy bay đi Paris cho tháng tới.

2. He **booked** a table at the restaurant for tonight.
   → Anh ấy đã đặt bàn tại nhà hàng cho tối nay.

3. They **booked** their holiday to Bali for June.
   → Họ đã đặt kỳ nghỉ hè tại Bali cho tháng Sáu.
```

### examples / light (nhẹ) / old - ok=False - 4.17s

```
1. I need to **light** the candles for the party tonight.
   → Tôi cần phải bật đèn cầy cho bữa tiệc đêm nay.

2. She decided to **light** the fire in the fireplace to keep warm.
   → Cô ấy quyết định bật lửa trong lò sưởi để giữ ấm.

3. The **light** on the car dashboard is flashing, so there might be a problem.
   → Đèn trên bảng đồng hồ của chiếc xe đang nhấp nháy, nên có thể có vấn đề.
```

### examples / light (nhẹ) / new - ok=False - 3.7s

```
1. She **adopted** a stray dog last week.
   → Tuần trước cô ấy đã nhận nuôi một chú chó hoang.
2. The **light** of the lamp was too dim for reading.
   → Đèn nhà chỉ sáng đủ để đọc sách thôi.
3. The **light** breeze made the flowers dance.
   → Bầu trời thoáng qua làm hoa duỗi tay.
```

### examples / match (trận đấu) / old - ok=True - 4.11s

```
1. [The teams decided to **match** against each other in the afternoon.]
   → [Nhóm đội quyết định sẽ đấu với nhau vào buổi chiều.]

2. [He missed the **match** due to a sudden illness.]
   → [Anh ấy bỏ qua trận đấu vì một cơn bệnh đột ngột.]

3. [The coach analyzed the **match** statistics to improve the team's performance.]
   → [Học viện phân tích thống kê của trận đấu để cải thiện phong cách thi đấu của đội.]
```

### examples / match (trận đấu) / new - ok=True - 3.6s

```
1. She **adopted** a stray dog last week.
   → Tuần trước cô ấy đã nhận nuôi một chú chó hoang.
2. He **played** in the **match** last weekend.
   → Anh ấy đã chơi trong trận đấu cuối tuần trước.
3. They are waiting for the **match** to start.
   → Họ đang chờ trận đấu bắt đầu.
```

### examples / present (trình bày, thuyết trình) / old - ok=True - 4.52s

```
1. **Presenting** your project to the class can be both exciting and nerve-wracking.
   → **Trình bày** dự án của bạn cho lớp học có thể vừa đầy hứng thú vừa làm bạn lo lắng.

2. **Presenting** the findings of the research at the conference was a significant moment for the team.
   → **Trình bày** kết quả nghiên cứu tại hội nghị là một sự kiện quan trọng với đội ngũ.

3. **Presenting** the information to the client is crucial for making a good impression.
   → **Trình bày** thông tin cho khách hàng là quan trọng để tạo ấn tượng tốt.
```

### examples / present (trình bày, thuyết trình) / new - ok=True - 3.81s

```
1. She **presented** her research findings to the board of directors.
   → Cô ấy đã trình bày kết quả nghiên cứu của mình cho ban quản trị.
   
2. He **presented** his thesis to the committee for approval.
   → Anh ấy đã trình bày luận án của mình cho ban kiểm duyệt.

3. She **presented** the award to the winner.
   → Cô ấy đã trao giải thưởng cho người chiến thắng.
```

### examples / well (giếng nước) / old - ok=True - 4.0s

```
1. **I have a well in my backyard.**
   → **Tôi có một giếng nước trong backyard của tôi.**

2. [Câu tiếng Anh]
   → [Bản dịch tiếng Việt]
   **I need to fix the well.**
   → **Tôi cần phải sửa giếng nước.**

3. [Câu tiếng Anh]
   → [Bản dịch tiếng Việt]
   **The well is deep.**
   → **Giếng nước sâu.**
```

### examples / well (giếng nước) / new - ok=True - 4.29s

```
1. She **well** knows the importance of regular exercise.
   → **...** cô ấy hiểu rõ tầm quan trọng của việc luyện tập thường xuyên.
   
Câu 2:
2. The **well** of the village was dry during the drought.
   → **...** giếng nước của làng bị cạn trong thời kỳ hạn hán.
   
Câu 3:
3. He had to dig a **well** to get fresh water in the desert.
   → **...** anh ấy phải đào một giếng để lấy nước sạch trong sa mạc.
```

### examples / improve (cải thiện) / old - ok=True - 4.86s

```
1. **I want to improve my English speaking skills.**
   → **Tôi muốn cải thiện kỹ năng nói tiếng Anh của mình.**

2. **She is working hard to improve her vocabulary.**
   → **She is working hard to improve her vocabulary.**

3. **The company is looking for ways to improve customer service.**
   → **Công ty đang tìm cách cải thiện服务质量.** (Đây là bản dịch hơi sai vì "customer service" trong tiếng Anh thường được dịch là "hiệu quả phục vụ khách hàng" hoặc "hiệu quả dịch vụ khách hàng", tùy ngữ cảnh. Một bản dịch chính xác hơn có thể là "hiệu quả phục vụ khách hàng" hoặc "hiệu quả dịch vụ khách hàng".)
```

### examples / improve (cải thiện) / new - ok=True - 3.95s

```
1. She **improved** her vocabulary significantly in the last month.
   → Cô ấy trong tháng qua đã cải thiện đáng kể vốn từ vựng của mình.

2. **Improve** your listening skills by practicing with audio materials.
   → Để cải thiện kỹ năng nghe, hãy练习使用音频材料练习。

3. The restaurant **improved** its food quality by using fresh ingredients.
   → Quán ăn đã cải thiện chất lượng món ăn bằng cách sử dụng nguyên liệu tươi.
```

### examples / begin (bắt đầu) / old - ok=True - 4.5s

```
1. **Begin** your presentation with a brief introduction to set the tone for the rest of the session.
   → **Bắt đầu** bài phát biểu bằng một lời giới thiệu ngắn gọn để tạo không khí cho phần còn lại của buổi họp.

2. **Begin** the project immediately to ensure it is completed on time.
   → **Bắt đầu** dự án ngay để đảm bảo rằng nó hoàn thành đúng thời hạn.

3. **Begin** your homework assignment by reviewing the course material and identifying key points.
   → **Bắt đầu** bài tập về nhà của bạn bằng cách xem lại nội dung khóa học và xác định các điểm chính.
```

### examples / begin (bắt đầu) / new - ok=True - 3.66s

```
1. She **begged** the shopkeeper for a discount.
   → Cô ấy đã xin cửa hàng cho giảm giá.
   
2. He **began** his career as a teacher.
   → Anh ấy đã bắt đầu sự nghiệp của mình là một giáo viên.
   
3. **Begin**ing tomorrow, I will be working from home.
   → Từ明天, tôi sẽ làm việc tại nhà.
```

### synonyms / bank (ngân hàng) / old - ok=True - 6.54s

```
"Từ bank trong tiếng Anh có nhiều nghĩa khác nhau dựa theo ngữ cảnh sử dụng. Chúng tôi sẽ xem xét 3 từ đồng nghĩa phổ biến nhất của "bank": bank, shore, và counter.

1. Bank: Đây là từ phổ biến nhất và có nhiều ý nghĩa nhất. Nó có thể chỉ một nơi ở bờ sông, biển, hoặc hồ, nơi người ta có thể đi bộ hoặc đứng. Ví dụ: "Tôi thường đi bộ đến bank để mua thức ăn nhanh." 

2. Shore: Từ này có nghĩa là bờ biển, bờ sông, hoặc bờ hồ. Ví dụ: "Tôi muốn đi dạo trên shore để tận hưởng không khí mát mẻ." 

3. Counter: Đây là từ được sử dụng trong các cửa hàng, tiệm tạp hóa, hoặc nhà hàng. Nó chỉ nơi mà nhân viên bán hàng đứng để phục vụ khách hàng. Ví dụ: "Tôi phải đi đến counter để thanh toán hóa đơn."

Như vậy, "bank" trong tiếng Anh có thể thay thế bằng "shore" hoặc "counter" trong một số ngữ cảnh, nhưng "bank" vẫn là từ phổ biến nhất và có nhiều ý nghĩa nhất.
```

### synonyms / bank (ngân hàng) / new - ok=True - 3.75s

```
- **bank** vs **bank**: "bank" trong tiếng Anh có nghĩa là "ngân hàng", trong tiếng Việt cũng chính là "ngân hàng". Trong ngữ cảnh này, "bank" không có sự khác biệt nào về nghĩa, chỉ khác về cách phát âm và viết tắt. 

Ví dụ:
- big: Anh ấy có một ý tưởng lớn.
- bank: Anh ấy có một ngân hàng.
```

### synonyms / book (đặt chỗ, đặt trước) / old - ok=True - 6.06s

```
Từ "book" trong tiếng Anh có nhiều đồng nghĩa khác nhau, tùy thuộc vào ngữ cảnh sử dụng. Dưới đây là một số ví dụ phổ biến:

1. **Schedule**: "Tôi đã đặt lịch với bác sĩ vào thứ Ba." Đây là cách sử dụng "book" để chỉ việc đặt lịch hẹn, thường dùng trong ngữ cảnh hẹn hò, khám chữa bệnh.

2. **Reservation**: "Tôi đã đặt phòng khách sạn từ tháng tới." Đây là cách sử dụng "book" để chỉ việc đặt chỗ, thường dùng trong ngữ cảnh đặt phòng khách sạn, tàu xe, vé máy bay.

3. **Register**: "Tôi đã đăng ký lớp học tiếng Anh vào tuần sau." Đây là cách sử dụng "book" để chỉ việc đăng ký tham gia, thường dùng trong ngữ cảnh đăng ký lớp học, hội thảo, sự kiện.

Các ví dụ cụ thể:
- Schedule: Tôi đã schedule cuộc họp với quản lý vào ngày 15.
- Reservation: Tôi đã đặt phòng khách sạn trong tuần tới.
- Register: Tôi đã register cho lớp học tiếng Anh vào tuần sau.
```

### synonyms / book (đặt chỗ, đặt trước) / new - ok=True - 4.58s

```
- **book** vs **reserve**: "Book" có nghĩa là đặt chỗ hoặc đặt trước, trong khi "reserve" có nghĩa là giữ chỗ hoặc bảo quản. 

  • Book: Anh muốn book một phòng tại khách sạn.
  • Reserve: Anh muốn reserve một phòng tại khách sạn.

- **book** vs **schedule**: "Book" thường liên quan đến việc đặt lịch hoặc thời gian, trong khi "schedule" liên quan đến việc lập kế hoạch hoặc sắp xếp thời gian.

  • Book: Anh muốn book một buổi hẹn với bác sĩ.
  • Schedule: Anh muốn schedule một buổi hẹn với bác sĩ.
```

### synonyms / light (nhẹ) / old - ok=True - 6.49s

```
Từ "light" có thể được thay thế bằng các từ như "mát mẻ", "mềm mại", và "mỏng manh". 

1. "Mát mẻ" - ví dụ: Cô ấy cảm thấy mát mẻ sau khi tắm.
2. "Mềm mại" - ví dụ: Tôi thích mặc quần áo mềm mại.
3. "Mỏng manh" - ví dụ: Cô ấy đang cố gắng giữ mỏng manh mối quan hệ với anh ấy.

Tuy nhiên, "light" còn có nghĩa khác biệt, đó là "sáng", "nhiều năng lượng", "lành mạnh", "mềm mại", "mỏng manh", "sáng sủa", "mềm mại", "mỏng manh", "sáng sủa", "mềm mại", "mỏng manh", "sáng sủa", "mềm mại", "mỏng manh". 

Ví dụ: "Sáng" - Mặt trời đã lên, sáng sủa và ấm áp. "Nhiều năng lượng" - Cô ấy rất năng động và có nhiều năng lượng. "Lành mạnh" - Anh ấy rất mạnh mẽ và kiên cường.
```

### synonyms / light (nhẹ) / new - ok=True - 4.23s

```
- **light** vs **mềm**: "light" thường dùng trong ngữ cảnh cụ thể, "mềm" thì rộng rãi hơn.
  • light: Có một cuốn sách light.
  • mềm: Cô ấy có một giọng nói mềm mại.

- **light** vs **mỏng**: "light" có nghĩa là nhẹ, "mỏng" có nghĩa là mỏng mảnh.
  • light: Mình muốn mua một chiếc váy light.
  • mỏng: Tôi cần một chiếc áo mỏng để mặc vào buổi sáng.
```

### synonyms / match (trận đấu) / old - ok=True - 7.24s

```
Từ "match" trong tiếng Anh có thể được hiểu và sử dụng với nhiều nghĩa khác nhau, tùy thuộc vào ngữ cảnh. Dưới đây là một số nghĩa phổ biến và ví dụ ngắn cho mỗi nghĩa:

1. Match (đối chiếu, tương xứng):
- Ví dụ: "Her outfit doesn't match her shoes." (Quần áo của cô ấy không hợp với đôi giày của cô ấy).

2. Match (sự kết hợp):
- Ví dụ: "The colors in the room don't match." (Những màu sắc trong phòng không hợp với nhau).

3. Match (đối đầu, so sánh):
- Ví dụ: "The two teams are evenly matched." (Những hai đội bóng này cân bằng, không thể phân thắng bại).

4. Match (đối chiếu, tương đương):
- Ví dụ: "This pen matches the one I have." (Bút này tương đương với bút tôi có).

5. Match (đối chiếu, tương tự):
- Ví dụ: "The two dresses match." (Đôi váy này tương tự với nhau).

6. Match (đối chiếu, phù hợp):
- Ví dụ: "Her outfit matches her personality." (Quần áo của cô ấy phù hợp với tính cách của cô ấy).

Như vậy, "match" có thể diễn tả nhiều ý nghĩa khác nhau, tùy theo ngữ cảnh sử dụng.
```

### synonyms / match (trận đấu) / new - ok=True - 4.7s

```
- **match** vs **battle**: "match" có nghĩa là trận đấu, trong khi "battle" có nghĩa là cuộc chiến. 
  • match: An exciting match between two top teams.
  • battle: A fierce battle for control of the city.

- **match** vs **fit**: "Match" trong ngữ cảnh tiếng Anh thường liên quan đến sự phù hợp về hình thức hoặc tính chất. "Fit" cũng có nghĩa tương tự, nhưng có thể được sử dụng trong nhiều ngữ cảnh hơn, từ việc phù hợp về hình thể đến việc phù hợp về ý nghĩa.
  • match: The shoes don't match with her outfit.
  • fit: The new coat fits me well.
```

### synonyms / present (trình bày, thuyết trình) / old - ok=True - 6.55s

```
Từ "present" trong tiếng Anh có thể có một số nghĩa khác nhau dựa trên ngữ cảnh sử dụng. Dưới đây là một số từ đồng nghĩa phổ biến và ví dụ ngắn cho mỗi từ:

1. **Present**: Có nghĩa là ở đây, hiện tại, hoặc là người biểu diễn trong một buổi biểu diễn. Ví dụ: "Anh ấy đã đến buổi tiệc, anh ấy là người biểu diễn trong buổi biểu diễn nhạc cụ."

2. **Appear**: Có nghĩa là xuất hiện hoặc hiển thị. Ví dụ: "Anh ấy đã xuất hiện trong buổi diễn nhạc cụ và biểu diễn một số bài hát."

3. **Appear**: Có nghĩa là xuất hiện hoặc xuất hiện trong một sự kiện hoặc cuộc họp. Ví dụ: "Anh ấy đã xuất hiện trong buổi họp mặt và chia sẻ về dự án mới."

Tất cả những từ này đều có nghĩa là người đó xuất hiện hoặc hiển thị ở một nơi hoặc trong một sự kiện, nhưng có sự khác biệt về ngữ cảnh sử dụng. "Present" thường liên quan đến việc xuất hiện trong một sự kiện hoặc buổi biểu diễn, trong khi "appear" có thể được sử dụng rộng rãi hơn để chỉ xuất hiện ở bất kỳ nơi nào.
```

### synonyms / present (trình bày, thuyết trình) / new - ok=True - 4.63s

```
- **present** vs **give**: "present" nhấn mạnh vào việc đưa ra một vật phẩm hoặc vật chất, trong khi "give" nhấn mạnh vào việc chuyển giao hoặc cung cấp một hành vi hoặc ý định.
  • present: An event organizer gave a present to each participant.
  • give: The teacher gave a lecture to the class.

- **present** vs **show**: "present" có thể bao gồm cả việc đưa ra và việc diễn ra, trong khi "show" chỉ nhấn mạnh vào việc diễn ra hoặc trình bày một sự kiện.
  • present: The teacher presented the lesson to the class.
  • show: The teacher showed the lesson to the class.
```

### synonyms / well (giếng nước) / old - ok=False - 5.87s

```
"Từ well" trong tiếng Anh có thể được thay thế bằng các từ như "good", "fine", "okay", "OK", "fine", "alright", "great" tùy thuộc vào ngữ cảnh và mức độ tích cực. 

1. "Good" là từ đồng nghĩa phổ biến nhất của "well". Ví dụ: "I'm feeling good today." (Tôi cảm thấy tốt hôm nay.)
2. "Fine" cũng là từ đồng nghĩa của "well". Ví dụ: "It's a fine day to go for a walk." (Đây là một ngày tốt để đi dạo.)
3. "Okay" hoặc "OK" là từ đồng nghĩa của "well" trong ngữ cảnh thông thường. Ví dụ: "It's okay to take a break." (Được phép nghỉ ngơi.) 

Ngoài ra, "well" còn có nghĩa cụ thể hơn trong ngữ cảnh y tế hoặc sức khỏe, ví dụ: "He's doing well in his recovery." (Anh ấy đang hồi phục tốt.)
```

### synonyms / well (giếng nước) / new - ok=True - 4.46s

```
- **good** vs **well**: "good" dùng để chỉ tính chất, "well" dùng để chỉ cách làm việc.
  • good: An excellent performance, you did a good job.
  • well: He sang well, his voice was very clear.

- **fine** vs **good**:
  • fine: The weather is fine, we can go for a walk.
  • good: The food is good, I enjoyed it very much.

- **okay** vs **good**:
  • okay: Everything is okay, we can proceed with the plan.
  • good: The presentation was good, it was informative and engaging.
```

### synonyms / improve (cải thiện) / old - ok=False - 5.53s

```
"Improve" trong tiếng Anh có nghĩa là cải thiện, nâng cao chất lượng, hiệu suất. Một số từ đồng nghĩa phổ biến của "improve" bao gồm:

1. Enhance: Đây là cách nói ngắn gọn hơn để nói về việc cải thiện hoặc tăng cường một điều gì đó. Ví dụ: Enhance the quality of your work.
2. Amplify: Đồng nghĩa với "tăng cường", "bình phong". Ví dụ: Amplify the sound of the music.
3. Elevate: Có nghĩa là nâng cao, tăng lên. Ví dụ: Elevate your mood by spending time in nature.

Như vậy, "improve" là một động từ mạnh mẽ, nhấn mạnh vào sự thay đổi tích cực, trong khi "enhance", "amplify", và "elevate" đều có nghĩa là tăng cường, nhưng cách diễn đạt có thể thay đổi một chút.
```

### synonyms / improve (cải thiện) / new - ok=True - 4.86s

```
- **improve** vs **enhance**: "improve" nhấn mạnh vào quá trình cải thiện, còn "enhance" nhấn mạnh vào việc tăng cường hoặc làm cho tốt hơn một điều gì đó.
  • improve: An effective way to improve your English is to practice speaking every day.
  • enhance: Enhancing your vocabulary can greatly enhance your ability to communicate in English.

- **improve** vs **rectify**: "improve" chỉ đơn giản là cải thiện hoặc làm tốt hơn, còn "rectify" nhấn mạnh vào việc sửa chữa hoặc giải quyết một vấn đề.
  • improve: We need to improve our study habits to get better grades.
  • rectify: It is important to rectify the mistakes in our work to ensure accuracy.
```

### synonyms / begin (bắt đầu) / old - ok=False - 5.89s

```
"Begin" có nghĩa là bắt đầu một hoạt động hoặc sự kiện. Một số từ đồng nghĩa phổ biến của "begin" gồm:

1. 开始 (khoái chiế): Ví dụ: "Anh bắt đầu học tiếng Anh từ hôm nay."
   - Đây là cách nói phổ biến trong tiếng Việt, diễn đạt ý nghĩa bắt đầu một hành trình học tập.

2. 开始 (khoai chye): Ví dụ: "Học sinh bắt đầu học bài mới vào buổi sáng."
   - Cách diễn đạt này gần giống với "begin" trong tiếng Anh, chỉ sự khởi đầu của một hoạt động.

3. 开始 (khoai chye): Ví dụ: "Chúng tôi bắt đầu cuộc họp vào lúc 10 giờ sáng."
   - Đây là cách diễn đạt thông dụng trong tiếng Việt, mô tả sự khởi đầu của một sự kiện.

Các từ trên đều diễn đạt ý nghĩa bắt đầu một hành động hay sự kiện, nhưng cách diễn đạt cụ thể có thể thay đổi tùy ngữ cảnh.
```

### synonyms / begin (bắt đầu) / new - ok=True - 3.17s

```
- **begin** vs **bắt đầu**: "begin" có tính chất nhẹ nhàng, "bắt đầu" thì mạnh mẽ hơn.
  • begin: An interesting story begins here.
  • bắt đầu: Một câu chuyện thú vị bắt đầu ở đây.
```

### usage / bank (ngân hàng) / old - ok=True - 8.61s

```
Từ "bank" trong ngữ pháp tiếng Anh có thể đi với các giới từ như "on", "in", "at", "with", "of". Tuy nhiên, "bank" thường được sử dụng với giới từ "on" và "in" trong cấu trúc ngữ pháp tiếng Anh.

1. "On the bank" và "In the bank" thường được sử dụng để chỉ một bên của một con sông, con kênh hoặc một bờ biển. Ví dụ: "I like to walk on the bank of the river" (Tôi thích đi dạo trên bờ sông).

2. "At the bank" và "In the bank" cũng có thể được sử dụng để chỉ một địa điểm cụ thể, ví dụ như một ngân hàng hoặc một địa điểm cố định. Ví dụ: "I'm going to the bank to deposit my money" (Tôi sẽ đến ngân hàng để gửi tiền).

Lỗi thường gặp khi sử dụng từ "bank" trong ngữ pháp tiếng Anh bao gồm:
- Sử dụng "bank" thay vì "bank" trong ngữ cảnh không đúng. Ví dụ: "I'm going to the bank to deposit my money" thay vì "I'm going to the bank to deposit my money" (Lỗi: "bank" nên được thay bằng "bank").
- Sử dụng "bank" không chính xác trong ngữ cảnh. Ví dụ: "I'm going to the bank to deposit my money" nên được sử dụng khi đang nói về một ngân hàng, không phải một con sông hoặc bờ biển.

Ví dụ:
- "I like to sit on the bank of the river and read a book" (Tôi thích ngồi trên bờ sông và đọc sách).
- "I'm going to the bank to withdraw some money" (Tôi sẽ đến ngân hàng để rút tiền).
```

### usage / bank (ngân hàng) / new - ok=False - 3.61s

```
**Cấu trúc:** use **in** + noun
**Lỗi hay gặp:** nói "use of" là sai.
**Ví dụ:** Tôi sử dụng máy tính trong học tập. (Sai: Tôi sử dụng máy tính của học tập)
- Sử dụng đúng: Tôi sử dụng máy tính trong học tập.
- Lỗi thường gặp: Tôi sử dụng máy tính của học tập.
```

### usage / book (đặt chỗ, đặt trước) / old - ok=True - 8.85s

```
Từ "book" trong tiếng Anh có nhiều nghĩa và sử dụng trong ngữ pháp khác nhau. Dưới đây là một số thông tin về cách sử dụng từ "book" trong ngữ pháp tiếng Anh, các cấu trúc phổ biến, lỗi thường gặp và ví dụ minh họa.

1. Từ "book" thường đi với các giới từ như "for", "with", "to", "about", "in", "on", "of", "at", "with", "for", "by", "in", "of", "from", "to", "about", "for", "to", "with", "in", "on", "of", "from", "to", "with", "in", "on", "of", "from", "to", "with", "in", "on", "of", "from", "to", "with", "in", "on", "of", "from", "to", "with", "in", "on", "of", "from", "to", "with", "in", "on", "of", "from", "to", "with", "in", "on", "of", "from", "to", "with", "in", "on", "of", "from", "to", "with", "in", "on", "of", "from", "to", "with", "in", "on", "of", "from", "to", "with", "in", "on", "of", "from", "to", "with", "in", "on", "of", "from", "to", "with", "in", "on", "of", "from", "to", "with", "in", "on", "of", "from", "to", "with", "in", "on", "of", "from", "to", "
```

### usage / book (đặt chỗ, đặt trước) / new - ok=True - 4.01s

```
**Cấu trúc:** book **up** (đặt trước)
**Lỗi hay gặp:** người ta hay lầm tưởng là "book up" (đặt chỗ) thay vì "book up" (đặt trước).
**Ví dụ:** 
- Không đúng: "I need to book up the room for the meeting." (Đây là lỗi, nên là "book up" để chỉ việc đặt trước chỗ cho sự kiện.)
- Đúng: "I need to book up the room for the meeting."
```

### usage / light (nhẹ) / old - ok=True - 6.27s

```
Từ "light" trong ngữ pháp tiếng Anh thường đi với giới từ "in" và "of". Ví dụ: light in the room, light of the moon. 

Các cấu trúc ngữ pháp phổ biến:
1. Light in/on/off the switch: Đèn được bật/tắt/giữa nút.
2. Light in/on the wall: Đèn được bật/tắt trên lan can.
3. Light in/on the table: Đèn được bật/tắt trên bàn.

Lỗi sai thường gặp:
1. Không sử dụng "in" hoặc "of" khi sử dụng "light" trong ngữ pháp tiếng Anh.
2. Sử dụng "light" không đúng ngữ cảnh, ví dụ: "The sun is a light in the sky" là sai, đúng là "The sun is a light in the sky" trong ngữ cảnh sáng tạo, nhưng trong ngữ cảnh thực tế, "The sun is a light source in the sky" là chính xác hơn.

Ví dụ:
1. Light in/on the wall: Đèn được bật/tắt trên lan can.
2. Light in/on the table: Đèn được bật/tắt trên bàn.
```

### usage / light (nhẹ) / new - ok=False - 3.81s

```
**Cấu trúc:** rely **on** + noun
**Lỗi hay gặp:** thường gặp lỗi "rely of" thay thế cho "rely on".
**Ví dụ:** Chúng ta cần reliance **on** sự hỗ trợ từ bạn. (đúng: We need reliance on your support.)
**Ví dụ:** An error in grammar often leads to misunderstandings. (đúng: Một lỗi trong ngữ pháp thường dẫn đến hiểu lầm.)
```

### usage / match (trận đấu) / old - ok=True - 6.72s

```
Từ "match" trong ngữ pháp tiếng Anh thường đi với các giới từ "to" và "with". Dưới đây là các cấu trúc ngữ pháp phổ biến và lỗi sai thường gặp khi sử dụng từ "match".

1. Cấu trúc phổ biến:
- Match to: Thường dùng để chỉ sự phù hợp giữa hai hoặc nhiều thứ.
Ví dụ: "The shirt matches to the skirt perfectly." (Áo vest phù hợp với váy hoàn hảo.)
- Match with: Thường dùng để chỉ sự tương đồng hoặc sự kết hợp giữa một thứ và một thứ khác.
Ví dụ: "The necklace matches with the dress." (Đồng hồ kết hợp với váy.)

2. Lỗi sai thường gặp:
- Sử dụng sai "match" với "with" hoặc "to": "The shirt matches with the skirt." (Đây là lỗi, nên là "The shirt matches to the skirt.")
- Sử dụng sai "match" với "to" hoặc "with": "The shirt matches to the dress." (Đây là lỗi, nên là "The shirt matches with the dress.")

Mỗi cấu trúc đều có ý nghĩa và ngữ cảnh cụ thể, và việc sử dụng chính xác từ "match" có thể giúp tăng cường sự chính xác và thuyết phục trong giao tiếp bằng tiếng Anh.
```

### usage / match (trận đấu) / new - ok=True - 3.36s

```
**Cấu trúc:** match **up** với + noun
**Lỗi hay gặp:** người học thường viết "match up to" là sai.
**Ví dụ:** Các câu hỏi cần được match up với đáp án chính xác. 
- Hoặc: Cần phải match up các số liệu thống kê để đảm bảo chính xác.
```

### usage / present (trình bày, thuyết trình) / old - ok=True - 8.81s

```
Từ "present" trong ngữ pháp tiếng Anh có nhiều nghĩa và thường đi kèm với các giới từ khác nhau. Dưới đây là một số cách sử dụng và cấu trúc phổ biến của từ "present":

1. Từ "present" có thể dùng làm động từ và cũng có thể làm danh từ. Khi dùng làm động từ, "present" có nghĩa là "cho tặng" hoặc "đặt ở chỗ nào đó". 

- Đi kèm với giới từ "in" khi dùng làm động từ: "Please present the book to me." (Xin vui lòng cho tôi cuốn sách này.)
- Đi kèm với giới từ "at" khi dùng làm động từ: "Present the book at the front of the class." (Đặt cuốn sách ở phía trước lớp.)
- Đi kèm với giới từ "to" khi dùng làm động từ: "Present the book to the teacher." (Cho thầy cô cuốn sách này.)

2. "Present" cũng có thể dùng làm danh từ, và có nghĩa là "người đang ở chỗ này" hoặc "người đang ở chỗ đó". 

- "Present" có thể đi kèm với giới từ "in" hoặc "at" khi dùng làm danh từ: "The present speaker is very knowledgeable." (Người thuyết trình hiện tại rất thông minh.)
- "Present" có thể đi kèm với giới từ "to" khi dùng làm danh từ: "The present speaker is the president of the company." (Người thuyết trình hiện tại là chủ tịch công ty.)

Lỗi thường gặp khi sử dụng từ "present" có thể bao gồm việc sử dụng sai giới từ hoặc sai nghĩa của từ này. Ví dụ, "present" không phải lúc nào cũng có nghĩa là "người đang ở chỗ này" hoặc "người đang ở chỗ đó". 

- Ví dụ sai: "Present the book to the teacher." (Đây là sai vì "
```

### usage / present (trình bày, thuyết trình) / new - ok=True - 3.45s

```
**Cấu trúc:** present **to** + noun
**Lỗi hay gặp:** thường mắc phải là sử dụng "presenting to" thay vì "present to".
**Ví dụ:** Ông sẽ trình bày bài thuyết trình đến ban giám khảo. (present to)
Ông đã thuyết trình cho nhóm sinh viên của mình. (present to)
```

### usage / well (giếng nước) / old - ok=True - 8.75s

```
Từ "well" trong ngữ pháp tiếng Anh thường đi với các giới từ sau: "with", "as", "by", "in", "through", "without", "into", "out of", "for", "to", "at", "on", "under", "above", "between", "among", "within", "against", "into", "throughout", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "with", "without", "
```

### usage / well (giếng nước) / new - ok=False - 3.77s

```
**Cấu trúc:** rely **on** + noun
**Lỗi hay gặp:** thường gặp lỗi "rely of" thay thế cho "rely on".
**Ví dụ:** An expert relies on research for accurate information. (Đối lập: An expert relies of research for accurate information - Lỗi)
Hoặc: I rely on my friend for advice. (Đối lập: I rely of my friend for advice - Lỗi)
```

### usage / improve (cải thiện) / old - ok=True - 7.55s

```
Từ "improve" trong ngữ pháp tiếng Anh thường đi kèm với giới từ "in" hoặc "by". Dưới đây là một số cấu trúc phổ biến và các lỗi thường gặp khi sử dụng từ "improve".

1. Từ "improve" đi kèm với giới từ "in" hoặc "by":
- Improving one's English skills
- Improving by reading more books
- Improving in math skills through practice

Lỗi thường gặp khi sử dụng từ "improve":
- Sử dụng "improve" thay thế cho từ "better" trong câu như: "I am improving my English better." (Đúng: "I am improving my English.")
- Sử dụng "improve" cho các động từ không thể cải thiện như: "I can improve my reading speed." (Đúng: "I can improve my reading skills.")

2. Ví dụ:
- Improving in math skills through practice: "Tôi muốn cải thiện kỹ năng toán của mình thông qua việc thực hành."
- Improving one's English skills: "Tôi muốn cải thiện kỹ năng tiếng Anh của mình."

3. Dùng "improve" trong câu:
- "She is improving her English by watching English movies."
- "The company is improving its customer service by providing more customer support options."

Trong ngữ cảnh học tiếng Anh, việc cải thiện kỹ năng là điều quan trọng. Bạn nên tìm cách cải thiện kỹ năng của mình bằng cách đọc nhiều, thực hành viết và nói, và tham gia các khóa học tiếng Anh.
```

### usage / improve (cải thiện) / new - ok=True - 3.47s

```
**Cấu trúc:** improve **by** + noun
**Lỗi hay gặp:** người ta thường mắc lỗi "improve by" thành "improve of".
**Ví dụ:** An effective way to improve by your speaking skills is to practice regularly.  
**Ví dụ:** Improving by your writing skills can be enhanced by reading more widely.
```

### usage / begin (bắt đầu) / old - ok=True - 7.7s

```
Từ "begin" trong tiếng Anh thường đi kèm với giới từ "to" hoặc "with". Ví dụ: "begin with" hoặc "begin to do". 

Các cấu trúc ngữ pháp phổ biến bao gồm:
1. "Begin with" - Thường dùng để mở đầu một ý hoặc một đoạn văn.
   Ví dụ: "Begin with the end in mind." (Đầu tiên hãy nghĩ đến kết quả cuối cùng.)
2. "Begin to do" - Sử dụng để chỉ hành động bắt đầu.
   Ví dụ: "I begin to understand the importance of this task." (Tôi bắt đầu hiểu tầm quan trọng của công việc này.)

Lỗi thường gặp bao gồm việc sử dụng "begin" thay cho "start" hoặc "beginning" thay cho "starting". Ví dụ:
- "He begins to arrive late." (Đây là lỗi, nên là "He starts to arrive late.")
- "He is beginning to learn." (Đây là lỗi, nên là "He is starting to learn.")

Trong tiếng Việt, cấu trúc tương tự có thể diễn đạt bằng cách sử dụng từ "bắt đầu" hoặc "bắt đầu học". Ví dụ:
- "Anh bắt đầu học tiếng Anh từ năm ngoái." (Anh bắt đầu học tiếng Anh từ năm ngoái.)
- "Em bắt đầu đến trường từ hôm nay." (Em bắt đầu đến trường từ hôm nay.)

Hy vọng những thông tin trên sẽ giúp bạn hiểu rõ hơn về cách sử dụng từ "begin" trong ngữ pháp tiếng Anh.
```

### usage / begin (bắt đầu) / new - ok=True - 3.27s

```
**Cấu trúc:** begin **with** + noun
**Lỗi thường gặp:** người ta thường nói "begin of" thay vì "begin with".
**Ví dụ:** Sự kiện quan trọng sẽ bắt đầu với một buổi lễ.  
Bài học sẽ bắt đầu với một phần giới thiệu.
```
