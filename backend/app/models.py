from pydantic import BaseModel, ConfigDict, Field, model_validator


class Card(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    id: str = Field(min_length=1)
    title: str = Field(min_length=1)
    details: str


class BoardColumn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    id: str = Field(min_length=1)
    title: str = Field(min_length=1)
    cardIds: list[str]


class BoardData(BaseModel):
    columns: list[BoardColumn]
    cards: dict[str, Card]

    @model_validator(mode="after")
    def validate_card_membership(self) -> "BoardData":
        column_ids = [column.id for column in self.columns]
        if len(column_ids) != len(set(column_ids)):
            raise ValueError("Column IDs must be unique.")

        card_ids = [
            card_id
            for column in self.columns
            for card_id in column.cardIds
        ]
        if len(card_ids) != len(set(card_ids)):
            raise ValueError("A card can belong to only one column.")
        if set(card_ids) != set(self.cards):
            raise ValueError("Every card must belong to exactly one column.")
        if any(card_id != card.id for card_id, card in self.cards.items()):
            raise ValueError("Card map keys must match card IDs.")

        return self
