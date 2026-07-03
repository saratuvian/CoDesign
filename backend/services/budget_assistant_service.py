from dataclasses import dataclass, field

from repositories.budget_repository import list_project_expenses
from repositories.project_repository import get_project_by_id
from services.project_summary_service import ProjectSummaryService


@dataclass(slots=True)
class BudgetGroupSummaryItem:
    label: str
    count: int = 0
    amount: float = 0.0


@dataclass(slots=True)
class InvoiceSummary:
    with_invoice: int = 0
    without_invoice: int = 0


@dataclass(slots=True)
class BudgetAssistantSummary:
    planned: float = 0.0
    committed: float = 0.0
    paid: float = 0.0
    remaining: float = 0.0
    utilization_pct: float = 0.0
    is_over_budget: bool = False
    expense_count: int = 0
    by_status: list[BudgetGroupSummaryItem] = field(default_factory=list)
    by_category: list[BudgetGroupSummaryItem] = field(default_factory=list)
    by_supplier: list[BudgetGroupSummaryItem] = field(default_factory=list)
    invoices: InvoiceSummary = field(default_factory=InvoiceSummary)


class BudgetAssistantService:
    @staticmethod
    def _text_or_default(value: object, default: str) -> str:
        if isinstance(value, str):
            text = value.strip()
            if text:
                return text
        return default

    @staticmethod
    def _has_invoice(expense: dict) -> bool:
        invoice_url = expense.get("invoiceUrl")
        invoice_file_name = expense.get("invoiceFileName")

        has_invoice_url = isinstance(invoice_url, str) and bool(invoice_url.strip())
        has_invoice_file_name = isinstance(invoice_file_name, str) and bool(invoice_file_name.strip())
        return has_invoice_url or has_invoice_file_name

    @staticmethod
    def _to_grouped_items(groups: dict[str, BudgetGroupSummaryItem]) -> list[BudgetGroupSummaryItem]:
        return sorted(
            groups.values(),
            key=lambda item: (-item.amount, item.label.lower()),
        )

    def build_budget_summary(self, project_id: str) -> BudgetAssistantSummary:
        if not isinstance(project_id, str) or not project_id.strip():
            raise ValueError("project_id is required")

        normalized_project_id = project_id.strip()

        project_data = get_project_by_id(normalized_project_id)
        if project_data is None:
            raise ValueError("project not found")

        expenses = list_project_expenses(normalized_project_id)

        project_summary_service = ProjectSummaryService()
        reusable_budget = project_summary_service.build_project_summary(normalized_project_id).budget

        status_groups: dict[str, BudgetGroupSummaryItem] = {}
        category_groups: dict[str, BudgetGroupSummaryItem] = {}
        supplier_groups: dict[str, BudgetGroupSummaryItem] = {}

        with_invoice = 0
        without_invoice = 0

        for expense in expenses:
            amount = project_summary_service._to_float(expense.get("cost"))

            status_label = self._text_or_default(expense.get("status"), "לא צוין")
            category_label = self._text_or_default(expense.get("category"), "לא צוין")
            supplier_label = self._text_or_default(expense.get("supplier"), "לא צוין")

            if status_label not in status_groups:
                status_groups[status_label] = BudgetGroupSummaryItem(label=status_label)
            if category_label not in category_groups:
                category_groups[category_label] = BudgetGroupSummaryItem(label=category_label)
            if supplier_label not in supplier_groups:
                supplier_groups[supplier_label] = BudgetGroupSummaryItem(label=supplier_label)

            status_groups[status_label].count += 1
            status_groups[status_label].amount += amount

            category_groups[category_label].count += 1
            category_groups[category_label].amount += amount

            supplier_groups[supplier_label].count += 1
            supplier_groups[supplier_label].amount += amount

            if self._has_invoice(expense):
                with_invoice += 1
            else:
                without_invoice += 1

        return BudgetAssistantSummary(
            planned=reusable_budget.planned,
            committed=reusable_budget.committed,
            paid=reusable_budget.paid,
            remaining=reusable_budget.remaining,
            utilization_pct=reusable_budget.utilization_pct,
            is_over_budget=reusable_budget.is_over_budget,
            expense_count=len(expenses),
            by_status=self._to_grouped_items(status_groups),
            by_category=self._to_grouped_items(category_groups),
            by_supplier=self._to_grouped_items(supplier_groups),
            invoices=InvoiceSummary(
                with_invoice=with_invoice,
                without_invoice=without_invoice,
            ),
        )
