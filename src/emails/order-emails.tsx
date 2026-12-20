import { Column, Link, Row, Section, Text } from "@react-email/components";
import type { Address, ShippingMethod } from "@/db/schema";
import { SHIPPING_OPTIONS } from "@/lib/constants";
import { formatDate, formatMnt, orderNumber } from "@/lib/utils";
import { C, EmailLayout, s } from "./layout";

// Customer emails (phase 9): confirmation, shipped, delivered, refunded, eBarimt receipt.

export type OrderEmailData = {
  id: number;
  createdAt: Date | string;
  customerName: string | null;
  items: { name: string; options: string | null; qty: number; unitPriceMnt: number }[];
  subtotalMnt: number;
  shippingMnt: number;
  taxMnt: number;
  totalMnt: number;
  refundedMnt: number;
  shippingMethod: ShippingMethod;
  address: Address | null;
  carrier: string | null;
  trackingNumber: string | null;
};

const hello = (name: string | null) => (name ? `Сайн байна уу, ${name.split(" ").at(-1)}!` : "Сайн байна уу!");
const orderUrl = (appUrl: string, id: number) => `${appUrl}/account/orders/${id}`;

function Items({ order }: { order: OrderEmailData }) {
  return (
    <Section style={s.box}>
      {order.items.map((it, i) => (
        <Row key={i} style={{ marginBottom: "8px" }}>
          <Column>
            <Text style={{ ...s.p, margin: 0 }}>{it.name}</Text>
            <Text style={{ ...s.small, margin: 0 }}>
              {it.options ? `${it.options} · ` : ""}
              {it.qty} ширхэг
            </Text>
          </Column>
          <Column align="right" style={{ verticalAlign: "top" }}>
            <Text style={{ ...s.p, margin: 0 }}>{formatMnt(it.unitPriceMnt * it.qty)}</Text>
          </Column>
        </Row>
      ))}
      <Row style={{ borderTop: `1px solid ${C.line}`, paddingTop: "8px" }}>
        <Column>
          <Text style={{ ...s.small, margin: 0 }}>Барааны дүн</Text>
          <Text style={{ ...s.small, margin: 0 }}>Хүргэлт ({SHIPPING_OPTIONS[order.shippingMethod].label})</Text>
          <Text style={{ ...s.p, fontWeight: 600, margin: "6px 0 0" }}>Нийт (НӨАТ орсон)</Text>
        </Column>
        <Column align="right">
          <Text style={{ ...s.small, margin: 0 }}>{formatMnt(order.subtotalMnt)}</Text>
          <Text style={{ ...s.small, margin: 0 }}>{order.shippingMnt ? formatMnt(order.shippingMnt) : "Үнэгүй"}</Text>
          <Text style={{ ...s.p, fontWeight: 600, margin: "6px 0 0" }}>{formatMnt(order.totalMnt)}</Text>
        </Column>
      </Row>
    </Section>
  );
}

function AddressBlock({ a }: { a: Address | null }) {
  if (!a) return null;
  return (
    <>
      <Text style={s.h2}>Хүргэх хаяг</Text>
      <Text style={{ ...s.p, margin: 0 }}>
        {a.name} · {a.phone}
      </Text>
      <Text style={{ ...s.small, margin: 0 }}>
        {a.city}, {a.district}, {a.khoroo}, {a.line1}
      </Text>
    </>
  );
}

const OrderButton = ({ appUrl, id }: { appUrl: string; id: number }) => (
  <Section style={{ margin: "24px 0 0" }}>
    <Link href={orderUrl(appUrl, id)} style={s.button}>
      Захиалгаа харах
    </Link>
  </Section>
);

export function OrderConfirmationEmail({ order, appUrl }: { order: OrderEmailData; appUrl: string }) {
  const n = orderNumber(order.id);
  return (
    <EmailLayout preview={`${n} захиалга баталгаажлаа — ${formatMnt(order.totalMnt)}`} appUrl={appUrl}>
      <Text style={s.h1}>Захиалга баталгаажлаа</Text>
      <Text style={s.p}>{hello(order.customerName)} Таны {n} захиалгын төлбөр QPay-аар төлөгдлөө. Бид бэлтгэж эхэлсэн бөгөөд хүргэлтэд гарахад дахин мэдэгдэнэ.</Text>
      <Text style={s.small}>Захиалсан: {formatDate(order.createdAt)}</Text>
      <Items order={order} />
      <AddressBlock a={order.address} />
      <Text style={{ ...s.small, marginTop: "16px" }}>И-баримт олгогдмогц тусад нь илгээнэ.</Text>
      <OrderButton appUrl={appUrl} id={order.id} />
    </EmailLayout>
  );
}

export function OrderShippedEmail({ order, appUrl }: { order: OrderEmailData; appUrl: string }) {
  const n = orderNumber(order.id);
  return (
    <EmailLayout preview={`${n} хүргэлтэд гарлаа`} appUrl={appUrl}>
      <Text style={s.h1}>Захиалга хүргэлтэд гарлаа</Text>
      <Text style={s.p}>{hello(order.customerName)} Таны {n} захиалга замдаа гарлаа.</Text>
      <Section style={s.box}>
        <Text style={{ ...s.small, margin: 0 }}>Хүргэгч</Text>
        <Text style={{ ...s.p, margin: "0 0 8px" }}>{order.carrier ?? "—"}</Text>
        <Text style={{ ...s.small, margin: 0 }}>Илгээмжийн дугаар</Text>
        <Text style={{ ...s.p, margin: 0, fontFamily: "Menlo, Consolas, monospace" }}>{order.trackingNumber ?? "—"}</Text>
      </Section>
      <Text style={s.p}>{order.shippingMethod === "express" ? "Шуурхай хүргэлт: өнөөдөртөө хүргэнэ." : "Стандарт хүргэлт: ихэвчлэн 2–3 хоногт хүргэнэ."} Жолооч хүргэхийн өмнө утсаар холбогдоно.</Text>
      <AddressBlock a={order.address} />
      <OrderButton appUrl={appUrl} id={order.id} />
    </EmailLayout>
  );
}

export function OrderDeliveredEmail({ order, appUrl }: { order: OrderEmailData; appUrl: string }) {
  const n = orderNumber(order.id);
  return (
    <EmailLayout preview={`${n} хүргэгдлээ`} appUrl={appUrl}>
      <Text style={s.h1}>Захиалга хүргэгдлээ</Text>
      <Text style={s.p}>{hello(order.customerName)} Таны {n} захиалга хүргэгдлээ. Таалагдсан гэж найдаж байна.</Text>
      <Text style={s.p}>Худалдан авсан бараандаа сэтгэгдэл үлдээвэл бусад худалдан авагчдад их тус болно.</Text>
      <Section style={{ margin: "24px 0 0" }}>
        <Link href={orderUrl(appUrl, order.id)} style={s.button}>
          Сэтгэгдэл бичих
        </Link>
      </Section>
      <Text style={{ ...s.small, marginTop: "20px" }}>Бараа гэмтэлтэй эсвэл буруу ирсэн бол хүргэлт ба буцаалтын нөхцөлийн дагуу бидэнтэй холбогдоорой.</Text>
    </EmailLayout>
  );
}

export function OrderRefundedEmail({ order, amountMnt, appUrl }: { order: OrderEmailData; amountMnt: number; appUrl: string }) {
  const n = orderNumber(order.id);
  const full = order.refundedMnt >= order.totalMnt;
  return (
    <EmailLayout preview={`${n}: ${formatMnt(amountMnt)} буцаалт`} appUrl={appUrl}>
      <Text style={s.h1}>Төлбөр буцаагдлаа</Text>
      <Text style={s.p}>
        {hello(order.customerName)} {n} захиалгын {formatMnt(amountMnt)}-ийг таны дансанд буцаан шилжүүллээ. Банкнаас хамаарч 1–3 ажлын өдөрт орно.
      </Text>
      <Section style={s.box}>
        <Text style={{ ...s.small, margin: 0 }}>Энэ удаа буцаасан</Text>
        <Text style={{ ...s.p, margin: "0 0 8px" }}>{formatMnt(amountMnt)}</Text>
        <Text style={{ ...s.small, margin: 0 }}>Нийт буцаасан / захиалгын дүн</Text>
        <Text style={{ ...s.p, margin: 0 }}>
          {formatMnt(order.refundedMnt)} / {formatMnt(order.totalMnt)}
        </Text>
      </Section>
      <Text style={s.small}>{full ? "Захиалга бүрэн буцаагдсан." : "Хэсэгчилсэн буцаалт."} И-баримтыг буцаалтын дүнгээр засварлана.</Text>
      <OrderButton appUrl={appUrl} id={order.id} />
    </EmailLayout>
  );
}

/** Lottery and QR data come straight from Verify.MN and are never stored (Verify.MN rule): this email is their only copy. */
export function EbarimtReceiptEmail({ orderId, ddtd, lottery, amountMnt, appUrl }: { orderId: number; ddtd: string | null; lottery: string | null; amountMnt: number; appUrl: string }) {
  const n = orderNumber(orderId);
  return (
    <EmailLayout preview={`${n} — И-баримт${lottery ? `, сугалаа ${lottery}` : ""}`} appUrl={appUrl}>
      <Text style={s.h1}>И-баримт</Text>
      <Text style={s.p}>{n} захиалгын И-баримт олгогдлоо.</Text>
      <Section style={s.box}>
        <Text style={{ ...s.small, margin: 0 }}>Дүн</Text>
        <Text style={{ ...s.p, margin: "0 0 8px" }}>{formatMnt(amountMnt)}</Text>
        {lottery && (
          <>
            <Text style={{ ...s.small, margin: 0 }}>Сугалааны дугаар</Text>
            <Text style={{ ...s.p, margin: "0 0 8px", fontFamily: "Menlo, Consolas, monospace", fontSize: "18px" }}>{lottery}</Text>
          </>
        )}
        {ddtd && (
          <>
            <Text style={{ ...s.small, margin: 0 }}>ДДТД</Text>
            <Text style={{ ...s.p, margin: 0, fontFamily: "Menlo, Consolas, monospace", fontSize: "12px", wordBreak: "break-all" }}>{ddtd}</Text>
          </>
        )}
      </Section>
      <Text style={s.small}>Сугалааны дугаараа ebarimt.mn эсвэл И-баримт аппликейшнд бүртгүүлнэ үү. Бид энэ дугаарыг хадгалдаггүй тул имэйлээ устгалгүй хадгалаарай.</Text>
    </EmailLayout>
  );
}

/** Short plain alert to the store owner (low stock, payment needing action, Verify.MN account problem). */
export function AdminAlertEmail({ title, lines, link, appUrl }: { title: string; lines: string[]; link?: { href: string; label: string }; appUrl: string }) {
  return (
    <EmailLayout preview={title} appUrl={appUrl}>
      <Text style={s.h1}>{title}</Text>
      {lines.map((l, i) => (
        <Text key={i} style={s.p}>
          {l}
        </Text>
      ))}
      {link && (
        <Section style={{ margin: "20px 0 0" }}>
          <Link href={`${appUrl}${link.href}`} style={s.button}>
            {link.label}
          </Link>
        </Section>
      )}
    </EmailLayout>
  );
}
