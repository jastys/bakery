from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    Flowable,
    Frame,
    KeepTogether,
    ListFlowable,
    ListItem,
    NextPageTemplate,
    PageBreak,
    PageTemplate,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)


DESKTOP = Path.home() / "Desktop"
OUT = DESKTOP / "Алгоритм_главного_бухгалтера_1С_мясное_производство.pdf"

FONT_DIR = Path("C:/Windows/Fonts")
REGULAR = FONT_DIR / "arial.ttf"
BOLD = FONT_DIR / "arialbd.ttf"
ITALIC = FONT_DIR / "ariali.ttf"

pdfmetrics.registerFont(TTFont("DocRegular", str(REGULAR)))
pdfmetrics.registerFont(TTFont("DocBold", str(BOLD)))
pdfmetrics.registerFont(TTFont("DocItalic", str(ITALIC)))


class ProcessRibbon(Flowable):
    def __init__(self, width, height=38 * mm):
        super().__init__()
        self.width = width
        self.height = height
        self.steps = [
            "Закупка\nсырья",
            "Склад\nсырья",
            "Передача\nв цех",
            "Выпуск\nпродукции",
            "Склад\nГП",
            "Розничные\nточки",
            "Продажи\nККМ",
            "Закрытие\nмесяца",
        ]

    def wrap(self, availWidth, availHeight):
        self.width = availWidth
        return availWidth, self.height

    def draw(self):
        c = self.canv
        gap = 3 * mm
        box_w = (self.width - gap * (len(self.steps) - 1)) / len(self.steps)
        box_h = 22 * mm
        y = 8 * mm
        for i, label in enumerate(self.steps):
            x = i * (box_w + gap)
            fill = colors.HexColor("#F5E8D7") if i % 2 == 0 else colors.HexColor("#E8F0EA")
            c.setFillColor(fill)
            c.setStrokeColor(colors.HexColor("#9C6B43"))
            c.roundRect(x, y, box_w, box_h, 3 * mm, fill=1, stroke=1)
            c.setFillColor(colors.HexColor("#2C2C2C"))
            c.setFont("DocBold", 8)
            lines = label.split("\n")
            for line_no, line in enumerate(lines):
                c.drawCentredString(x + box_w / 2, y + 13 * mm - line_no * 4.5 * mm, line)
            if i < len(self.steps) - 1:
                ax = x + box_w + 0.7 * mm
                ay = y + box_h / 2
                c.setStrokeColor(colors.HexColor("#9C6B43"))
                c.setLineWidth(1.2)
                c.line(ax, ay, ax + gap - 1.4 * mm, ay)
                c.line(ax + gap - 1.4 * mm, ay, ax + gap - 3.2 * mm, ay + 1.7 * mm)
                c.line(ax + gap - 1.4 * mm, ay, ax + gap - 3.2 * mm, ay - 1.7 * mm)


def bullet_items(items, style):
    return ListFlowable(
        [ListItem(Paragraph(item, style), bulletColor=colors.HexColor("#9C6B43")) for item in items],
        bulletType="bullet",
        start="circle",
        leftIndent=12,
        bulletFontName="DocRegular",
        bulletFontSize=7,
    )


def numbered_items(items, style):
    return ListFlowable(
        [ListItem(Paragraph(item, style)) for item in items],
        bulletType="1",
        leftIndent=14,
        bulletFontName="DocBold",
        bulletFontSize=8.5,
    )


def section(title, body):
    return KeepTogether([Paragraph(title, ST["Section"]), Spacer(1, 2.5 * mm), body, Spacer(1, 5 * mm)])


def header_footer(canvas, doc):
    canvas.saveState()
    w, h = A4
    canvas.setFillColor(colors.HexColor("#5B4636"))
    canvas.setFont("DocRegular", 8)
    canvas.drawString(18 * mm, 12 * mm, "Алгоритм работы главного бухгалтера в 1С:КА")
    canvas.drawRightString(w - 18 * mm, 12 * mm, f"стр. {doc.page}")
    canvas.setStrokeColor(colors.HexColor("#E4D6C7"))
    canvas.line(18 * mm, 16 * mm, w - 18 * mm, 16 * mm)
    canvas.restoreState()


def cover(canvas, doc):
    canvas.saveState()
    w, h = A4
    canvas.setFillColor(colors.HexColor("#5B4636"))
    canvas.rect(0, h - 55 * mm, w, 55 * mm, fill=1, stroke=0)
    canvas.setFillColor(colors.HexColor("#F7EFE5"))
    canvas.setFont("DocBold", 22)
    canvas.drawString(22 * mm, h - 27 * mm, "Алгоритм работы")
    canvas.setFont("DocBold", 18)
    canvas.drawString(22 * mm, h - 39 * mm, "главного бухгалтера")
    canvas.setFont("DocRegular", 11)
    canvas.drawString(22 * mm, h - 49 * mm, "1С: Комплексная автоматизация")

    canvas.setFillColor(colors.HexColor("#9C6B43"))
    canvas.roundRect(22 * mm, h - 100 * mm, 166 * mm, 33 * mm, 4 * mm, fill=1, stroke=0)
    canvas.setFillColor(colors.white)
    canvas.setFont("DocBold", 13)
    canvas.drawString(30 * mm, h - 80 * mm, "Производственное предприятие мясной промышленности")
    canvas.setFont("DocRegular", 10.5)
    canvas.drawString(30 * mm, h - 91 * mm, "с реализацией продукции через розничные торговые точки")

    canvas.setFillColor(colors.HexColor("#F5E8D7"))
    canvas.roundRect(22 * mm, h - 167 * mm, 166 * mm, 44 * mm, 4 * mm, fill=1, stroke=0)
    canvas.setFillColor(colors.HexColor("#2C2C2C"))
    canvas.setFont("DocBold", 11)
    canvas.drawString(30 * mm, h - 138 * mm, "Назначение документа")
    canvas.setFont("DocRegular", 9.5)
    lines = [
        "Документ описывает контрольную последовательность действий главного бухгалтера:",
        "от закупки мясного сырья и выпуска продукции до розничной выручки,",
        "расчета себестоимости и закрытия месяца.",
    ]
    for i, line in enumerate(lines):
        canvas.drawString(30 * mm, h - (150 + i * 6) * mm, line)

    canvas.setFillColor(colors.HexColor("#5B4636"))
    canvas.setFont("DocRegular", 9)
    canvas.drawString(22 * mm, 24 * mm, "Подготовлено на основании приложенной схемы бизнес-процесса")
    canvas.restoreState()


styles = getSampleStyleSheet()
ST = {
    "Body": ParagraphStyle(
        "Body",
        parent=styles["BodyText"],
        fontName="DocRegular",
        fontSize=9.2,
        leading=13,
        textColor=colors.HexColor("#2C2C2C"),
        spaceAfter=2,
    ),
    "Small": ParagraphStyle(
        "Small",
        parent=styles["BodyText"],
        fontName="DocRegular",
        fontSize=8.1,
        leading=11,
        textColor=colors.HexColor("#2C2C2C"),
    ),
    "Section": ParagraphStyle(
        "Section",
        parent=styles["Heading2"],
        fontName="DocBold",
        fontSize=13.5,
        leading=16,
        textColor=colors.HexColor("#5B4636"),
        spaceBefore=4,
        spaceAfter=2,
    ),
    "Sub": ParagraphStyle(
        "Sub",
        parent=styles["Heading3"],
        fontName="DocBold",
        fontSize=10.5,
        leading=13,
        textColor=colors.HexColor("#7B5437"),
        spaceAfter=2,
    ),
    "Title": ParagraphStyle(
        "Title",
        parent=styles["Title"],
        fontName="DocBold",
        fontSize=16,
        leading=20,
        alignment=TA_CENTER,
        textColor=colors.HexColor("#5B4636"),
    ),
    "Callout": ParagraphStyle(
        "Callout",
        parent=styles["BodyText"],
        fontName="DocBold",
        fontSize=9.5,
        leading=13,
        textColor=colors.HexColor("#2C2C2C"),
        alignment=TA_LEFT,
    ),
}


def build():
    doc = SimpleDocTemplate(
        str(OUT),
        pagesize=A4,
        rightMargin=18 * mm,
        leftMargin=18 * mm,
        topMargin=18 * mm,
        bottomMargin=22 * mm,
    )
    frame = Frame(doc.leftMargin, doc.bottomMargin, doc.width, doc.height, id="normal")
    doc.addPageTemplates(
        [
            PageTemplate(id="cover", frames=frame, onPage=cover),
            PageTemplate(id="body", frames=frame, onPage=header_footer),
        ]
    )

    story = [Spacer(1, 245 * mm), NextPageTemplate("body"), PageBreak()]

    story += [
        Paragraph("Общая логика процесса", ST["Title"]),
        Spacer(1, 5 * mm),
        ProcessRibbon(doc.width),
        Spacer(1, 3 * mm),
        Paragraph(
            "Главный бухгалтер контролирует, чтобы вся цепочка была замкнута: сырье поступило на склад, "
            "передано в производство, превратилось в готовую продукцию, перемещено в магазины, продано через ККМ, "
            "а деньги, НДС, себестоимость и остатки корректно отражены в учете.",
            ST["Body"],
        ),
        Spacer(1, 4 * mm),
    ]

    chain_data = [
        ["Этап", "Документ 1С", "Главный контроль"],
        ["Закупка", "Приобретение товаров и услуг", "цена, НДС, партия, срок годности, поставщик"],
        ["Склад сырья", "Поступление / складские ордера", "остатки, партии, материально ответственное лицо"],
        ["Производство", "Передача материалов, выпуск продукции", "нормы расхода, отходы, брак, НЗП"],
        ["Готовая продукция", "Оприходование выпуска", "количество, спецификация, плановая цена"],
        ["Розница", "Перемещение товаров", "склады магазинов, партии, сроки годности"],
        ["Продажи", "Отчет о розничных продажах", "ККМ, эквайринг, возвраты, выручка"],
        ["Закрытие", "Расчет себестоимости, закрытие месяца", "20, 41, 43, 44, 90, НДС, прибыль"],
    ]
    chain_table = Table(chain_data, colWidths=[30 * mm, 55 * mm, 78 * mm], repeatRows=1)
    chain_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#5B4636")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "DocBold"),
                ("FONTNAME", (0, 1), (-1, -1), "DocRegular"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("LEADING", (0, 0), (-1, -1), 10),
                ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#D8C8B8")),
                ("BACKGROUND", (0, 1), (-1, -1), colors.HexColor("#FFFDFC")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.HexColor("#FFFDFC"), colors.HexColor("#F8F1EA")]),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story += [chain_table, Spacer(1, 6 * mm)]

    sections = [
        (
            "1. Настройка учетной модели",
            [
                "Создать организацию, производственное подразделение, склад сырья, склад готовой продукции, розничные склады, кассы ККМ и банковские счета.",
                "Разделить номенклатуру на сырье, материалы, упаковку, полуфабрикаты, готовую продукцию, отходы, брак и списания.",
                "Вести партии, сроки годности, единицы измерения и склады по каждой торговой точке.",
                "Настроить статьи затрат: сырье, упаковка, зарплата, взносы, энергия, амортизация, аренда, транспорт, потери.",
                "Задать ресурсные спецификации или рецептуры и правила расчета себестоимости.",
            ],
        ),
        (
            "2. Закупка сырья и материалов",
            [
                "Оформить документ Приобретение товаров и услуг по каждому поступлению.",
                "Проверить поставщика, договор, цену, количество, НДС, склад, партию и срок годности.",
                "При расхождениях оформить акт или корректировку.",
                "Проконтролировать входной НДС и задолженность перед поставщиком.",
            ],
        ),
        (
            "3. Передача сырья в производство",
            [
                "Передать сырье со склада в цех документом передачи материалов в производство или через производственный заказ.",
                "Указать партию, количество, подразделение, статью затрат и склад-отправитель.",
                "Сравнить фактический расход с рецептурой и нормами.",
                "Не допускать отрицательных остатков и неконтролируемого списания просроченных партий.",
            ],
        ),
        (
            "4. Производство и выпуск продукции",
            [
                "Оформить выпуск готовой продукции с указанием спецификации, количества и склада готовой продукции.",
                "Отразить фактический расход сырья, возвратные отходы, брак и технологические потери.",
                "Для разделки мяса выделять отдельный этап: туша или полутуша -> части, обрезь, жир, кости.",
                "Контролировать незавершенное производство, отклонения от норм и корректность статей калькуляции.",
            ],
        ),
        (
            "5. Передача готовой продукции в розницу",
            [
                "Оформить перемещение со склада готовой продукции на склад конкретной торговой точки.",
                "Сохранить партию, срок годности, количество и материально ответственное лицо.",
                "Проверить, что товар списан с основного склада и поступил в магазин без отрицательных остатков.",
            ],
        ),
        (
            "6. Розничная реализация",
            [
                "Ежедневно загружать или вводить Отчет о розничных продажах по каждой ККМ.",
                "Проверять номенклатуру, количество, розничные цены, НДС и форму оплаты.",
                "Сверять наличную выручку с кассой, а карты и СБП - с банком и эквайрингом.",
                "Отдельно контролировать возвраты покупателей и корректность списания себестоимости.",
            ],
        ),
        (
            "7. Возвраты, списания и инвентаризация",
            [
                "Возвраты покупателей оформлять отдельными документами возврата.",
                "Просрочку, порчу, усушку, бой и брак оформлять списанием товаров или актом порчи.",
                "По итогам инвентаризации отражать излишки, недостачи и решения по виновным лицам.",
                "Разделять нормируемые потери и сверхнормативные списания для налогового учета.",
            ],
        ),
        (
            "8. Закрытие месяца",
            [
                "Проверить первичные документы: закупки, производство, перемещения, продажи, возвраты, банк, кассу и зарплату.",
                "Проверить отрицательные остатки, партии, сроки годности и незавершенное производство.",
                "Выполнить расчет себестоимости, распределить косвенные расходы и закрыть производственные счета.",
                "Сформировать финансовый результат и сверить НДС, книгу покупок и книгу продаж.",
            ],
        ),
    ]

    for title, items in sections[:4]:
        story.append(section(title, numbered_items(items, ST["Body"])))

    story.append(PageBreak())

    for title, items in sections[4:]:
        story.append(section(title, numbered_items(items, ST["Body"])))

    story += [
        Paragraph("Контрольный чек-лист главного бухгалтера", ST["Section"]),
        Spacer(1, 2 * mm),
        bullet_items(
            [
                "Сырье поступило по документам, партиям и срокам годности.",
                "Расход сырья в производстве соответствует рецептурам или объясненным отклонениям.",
                "Выпуск готовой продукции отражен на правильном складе и с корректной аналитикой.",
                "Перемещения в розницу оформлены по каждой торговой точке.",
                "Отчеты ККМ, касса, эквайринг и банк сходятся по дням.",
                "Возвраты, просрочка, порча и недостачи подтверждены актами.",
                "Себестоимость рассчитана без отрицательных остатков и незакрытого НЗП.",
                "ОСВ, анализ счетов 20, 41, 43, 44, 90 и отчеты по НДС проверены.",
            ],
            ST["Body"],
        ),
        Spacer(1, 5 * mm),
    ]

    doc.build(story)
    print(OUT)


if __name__ == "__main__":
    build()
