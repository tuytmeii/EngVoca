"use client";

import Link from "next/link";
import { ArrowLeft, BookOpen, CircleHelp, Mail, MessageCircle } from "lucide-react";

const FAQS = [
  ["Làm sao để đồng bộ tiến độ?", "Mở lại trang hoặc đăng nhập trên thiết bị khác; tiến độ được lưu tự động sau mỗi lần ôn tập."],
  ["Vì sao một số chủ đề bị khóa?", "Chủ đề có nhãn Plus hoặc Premium yêu cầu gói tương ứng. Bạn vẫn nhìn thấy chủ đề nhưng cần nâng cấp để học."],
  ["AI dùng quota như thế nào?", "Quota được tính theo tính năng và gói hiện tại. Khi hết quota, hệ thống sẽ hiển thị thời điểm có thể dùng lại."],
  ["Tôi cần hỗ trợ thanh toán ở đâu?", "Gửi mã đơn hàng và email tài khoản qua kênh hỗ trợ để được kiểm tra trạng thái giao dịch."],
];

export default function HelpPage() {
  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="flex items-center gap-4">
        <Link href="/dashboard" className="p-2 rounded-xl hover:bg-surface text-gray-500"><ArrowLeft className="w-5 h-5" /></Link>
        <div><p className="text-xs font-bold uppercase tracking-wider text-primary-500">Trung tâm hỗ trợ</p><h1 className="text-3xl font-extrabold text-foreground">Trợ giúp EngVoca</h1></div>
      </div>
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-primary-50 dark:bg-primary-900/20"><BookOpen className="w-6 h-6 text-primary-500 mb-3" /><h2 className="font-bold text-foreground">Học từ vựng</h2><p className="text-sm text-gray-500 mt-1">Từ điển, flashcard, practice và review.</p></div>
        <div className="p-5 rounded-2xl bg-violet-50 dark:bg-violet-900/20"><MessageCircle className="w-6 h-6 text-violet-500 mb-3" /><h2 className="font-bold text-foreground">AI học tập</h2><p className="text-sm text-gray-500 mt-1">Hỏi đáp, giải thích và luyện tập với AI.</p></div>
        <div className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-900/20"><Mail className="w-6 h-6 text-amber-500 mb-3" /><h2 className="font-bold text-foreground">Liên hệ</h2><p className="text-sm text-gray-500 mt-1">Gửi thông tin tài khoản và mã đơn khi cần hỗ trợ.</p></div>
      </div>
      <section className="bg-surface-elevated rounded-3xl border border-border-color p-6 space-y-5">
        <div className="flex items-center gap-2"><CircleHelp className="w-5 h-5 text-primary-500" /><h2 className="text-xl font-bold text-foreground">Câu hỏi thường gặp</h2></div>
        {FAQS.map(([question, answer]) => <details key={question} className="group border-b border-border-color pb-4"><summary className="cursor-pointer font-semibold text-foreground list-none flex justify-between">{question}<span className="text-primary-500">+</span></summary><p className="text-sm text-gray-500 mt-2 pr-8">{answer}</p></details>)}
      </section>
    </div>
  );
}
