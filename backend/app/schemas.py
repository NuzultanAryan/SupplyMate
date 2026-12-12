from pydantic import BaseModel, ConfigDict, EmailStr, Field


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    business_name: str = Field(min_length=2, max_length=160)
    business_type: str = "food_beverage"


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class BusinessOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    business_name: str
    business_type: str
    is_demo: bool


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    email: str
    role: str


class MeOut(BaseModel):
    user: UserOut
    business: BusinessOut
    can_approve: bool


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    me: MeOut
